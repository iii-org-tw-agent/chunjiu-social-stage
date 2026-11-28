# 無畫面 Blender：載入 blender_mcp_addon，開 TCP 8888，主執行緒負責處理指令佇列
import sys, time
sys.path.insert(0, '/home/claude/ext/blender-mcp-bridge')
import bpy
import blender_mcp_addon as A
A.register()
from blender_mcp_addon.server import BlenderMCPServer
srv = BlenderMCPServer()
srv.start_server('127.0.0.1', 8888)
print('BLENDER', bpy.app.version_string, 'addon server on 8888', flush=True)
while True:
    try:
        srv._process_queue()
    except Exception as e:
        print('queue error:', e, flush=True)
    time.sleep(0.01)
