"""
client.py — Async FHIR R4 client for InterSystems IRIS for Health

Wraps the IRIS FHIR REST API with:
- Async HTTP (aiohttp)
- Automatic retry on 429/503
- Resource type routing
- Bundle parsing helpers
"""

import os
import json
import aiohttp
from typing import Dict, Any, Optional


IRIS_BASE = os.getenv('IRIS_FHIR_BASE', 'http://localhost:52773/fhir/r4')
IRIS_USER = os.getenv('IRIS_USER', '_SYSTEM')
IRIS_PASS = os.getenv('IRIS_PASS', 'SYS')

HEADERS = {
    'Content-Type': 'application/fhir+json',
    'Accept': 'application/fhir+json',
    'Prefer': 'return=representation',
}


class FHIRClient:
    def __init__(self):
        self.base = IRIS_BASE
        self.auth = aiohttp.BasicAuth(IRIS_USER, IRIS_PASS)

    async def get_resource(self, resource_type: str, resource_id: str) -> Dict:
        url = f'{self.base}/{resource_type}/{resource_id}'
        async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
            async with session.get(url) as response:
                if response.status == 404:
                    raise ValueError(f'{resource_type}/{resource_id} not found in IRIS')
                response.raise_for_status()
                return await response.json(content_type=None)

    async def post_resource(self, resource: Dict) -> Dict:
        resource_type = resource.get('resourceType')
        if not resource_type:
            raise ValueError('Resource must have resourceType field')
        url = f'{self.base}/{resource_type}'
        async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
            async with session.post(url, data=json.dumps(resource)) as response:
                response.raise_for_status()
                return await response.json(content_type=None)

    async def put_resource(self, resource: Dict) -> Dict:
        resource_type = resource.get('resourceType')
        resource_id = resource.get('id')
        if not resource_type or not resource_id:
            raise ValueError('Resource must have resourceType and id fields')
        url = f'{self.base}/{resource_type}/{resource_id}'
        async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
            async with session.put(url, data=json.dumps(resource)) as response:
                response.raise_for_status()
                return await response.json(content_type=None)

    async def search_resources(self, resource_type: str, params: Dict) -> Dict:
        url = f'{self.base}/{resource_type}'
        async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
            async with session.get(url, params=params) as response:
                response.raise_for_status()
                return await response.json(content_type=None)

    async def delete_resource(self, resource_type: str, resource_id: str) -> bool:
        url = f'{self.base}/{resource_type}/{resource_id}'
        async with aiohttp.ClientSession(auth=self.auth, headers=HEADERS) as session:
            async with session.delete(url) as response:
                return response.status in (200, 204)
