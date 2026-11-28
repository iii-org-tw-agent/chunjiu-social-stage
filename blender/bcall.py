# 透過 blender-mcp-bridge（MCP over HTTP）呼叫 Blender 工具
# 用法：python bcall.py list | python bcall.py <tool> '<json>' | python bcall.py --batch calls.json
import asyncio, json, sys
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client
URL = 'http://127.0.0.1:8008/mcp/'
async def main():
    async with streamablehttp_client(URL) as (r, w, _):
        async with ClientSession(r, w) as s:
            await s.initialize()
            if sys.argv[1] == 'list':
                for t in (await s.list_tools()).tools: print(t.name, '-', (t.description or '').split('\n')[0][:90])
                return
            calls = json.load(open(sys.argv[2])) if sys.argv[1] == '--batch' else [[sys.argv[1], json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}]]
            for name, args in calls:
                res = await s.call_tool(name, args)
                txt = ' '.join(getattr(c, 'text', str(c)) for c in res.content)
                print(f'[{name}]', ('ERROR ' if res.isError else ''), txt[:600], flush=True)
asyncio.run(main())
