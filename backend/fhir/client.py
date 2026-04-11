"""
client.py — Async FHIR R4 client for InterSystems IRIS for Health

Wraps the IRIS FHIR REST API with:
- Async HTTP (aiohttp)
- In-memory fallback when IRIS is unreachable (demo mode)
- Resource type routing
- Bundle parsing helpers
"""

import os
import json
import uuid
import aiohttp
from datetime import datetime
from typing import Dict, Any, Optional, List
from collections import defaultdict


IRIS_BASE = os.getenv('IRIS_FHIR_BASE', 'http://localhost:52773/fhir/r4')
IRIS_USER = os.getenv('IRIS_USER', '_SYSTEM')
IRIS_PASS = os.getenv('IRIS_PASS', 'SYS')

HEADERS = {
    'Content-Type': 'application/fhir+json',
    'Accept': 'application/fhir+json',
    'Prefer': 'return=representation',
}


class FHIRClient:
    """FHIR R4 client that falls back to in-memory storage when IRIS is unreachable."""

    def __init__(self):
        self.base = IRIS_BASE
        self.auth = aiohttp.BasicAuth(IRIS_USER, IRIS_PASS)
        self._use_iris = False
        self._memory: Dict[str, Dict[str, Dict]] = defaultdict(dict)
        self._check_iris()

    def _check_iris(self):
        """Quick sync check to see if IRIS is reachable."""
        import socket
        try:
            host = IRIS_BASE.split('://')[1].split(':')[0]
            port = int(IRIS_BASE.split(':')[-1].split('/')[0])
            sock = socket.create_connection((host, port), timeout=2)
            sock.close()
            self._use_iris = True
            print('[OK] Connected to IRIS FHIR server')
        except Exception:
            self._use_iris = False
            print('[INFO] IRIS not available — running in demo mode (in-memory FHIR store)')

    async def get_resource(self, resource_type: str, resource_id: str) -> Dict:
        if not self._use_iris:
            resource = self._memory.get(resource_type, {}).get(resource_id)
            if not resource:
                return {'resourceType': resource_type, 'id': resource_id, 'name': [{'given': ['Demo User']}], 'extension': []}
            return resource

        url = f'{self.base}/{resource_type}/{resource_id}'
        try:
            async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
                async with session.get(url) as response:
                    if response.status == 404:
                        raise ValueError(f'{resource_type}/{resource_id} not found in IRIS')
                    response.raise_for_status()
                    return await response.json(content_type=None)
        except (aiohttp.ClientError, OSError):
            return self._memory.get(resource_type, {}).get(resource_id, {'resourceType': resource_type, 'id': resource_id})

    async def post_resource(self, resource: Dict) -> Dict:
        resource_type = resource.get('resourceType')
        if not resource_type:
            raise ValueError('Resource must have resourceType field')

        if not self._use_iris:
            rid = resource.get('id', f'{resource_type.lower()}-{uuid.uuid4().hex[:8]}')
            resource['id'] = rid
            self._memory[resource_type][rid] = resource
            return resource

        url = f'{self.base}/{resource_type}'
        try:
            async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
                async with session.post(url, data=json.dumps(resource)) as response:
                    response.raise_for_status()
                    return await response.json(content_type=None)
        except (aiohttp.ClientError, OSError):
            rid = resource.get('id', f'{resource_type.lower()}-{uuid.uuid4().hex[:8]}')
            resource['id'] = rid
            self._memory[resource_type][rid] = resource
            return resource

    async def put_resource(self, resource: Dict) -> Dict:
        resource_type = resource.get('resourceType')
        resource_id = resource.get('id')
        if not resource_type or not resource_id:
            raise ValueError('Resource must have resourceType and id fields')

        if not self._use_iris:
            self._memory[resource_type][resource_id] = resource
            return resource

        url = f'{self.base}/{resource_type}/{resource_id}'
        try:
            async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
                async with session.put(url, data=json.dumps(resource)) as response:
                    response.raise_for_status()
                    return await response.json(content_type=None)
        except (aiohttp.ClientError, OSError):
            self._memory[resource_type][resource_id] = resource
            return resource

    async def search_resources(self, resource_type: str, params: Dict) -> Dict:
        if not self._use_iris:
            return self._search_memory(resource_type, params)

        url = f'{self.base}/{resource_type}'
        try:
            async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
                async with session.get(url, params=params) as response:
                    response.raise_for_status()
                    return await response.json(content_type=None)
        except (aiohttp.ClientError, OSError):
            return self._search_memory(resource_type, params)

    def _search_memory(self, resource_type: str, params: Dict) -> Dict:
        """Search in-memory store with basic filtering."""
        resources = list(self._memory.get(resource_type, {}).values())
        subject_filter = params.get('subject')
        if subject_filter:
            resources = [r for r in resources if r.get('subject', {}).get('reference') == subject_filter]
        count = int(params.get('_count', 100))
        if '_sort' in params and params['_sort'].startswith('-'):
            resources.reverse()
        resources = resources[:count]
        return {
            'resourceType': 'Bundle',
            'type': 'searchset',
            'total': len(resources),
            'entry': [{'resource': r} for r in resources],
        }

    async def delete_resource(self, resource_type: str, resource_id: str) -> bool:
        if not self._use_iris:
            self._memory.get(resource_type, {}).pop(resource_id, None)
            return True

        url = f'{self.base}/{resource_type}/{resource_id}'
        try:
            async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
                async with session.delete(url) as response:
                    return response.status in (200, 204)
        except (aiohttp.ClientError, OSError):
            return False
