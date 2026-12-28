"""Local stdio MCP bridge for Thornhold's Blender asset pipeline."""

from pathlib import Path
import asyncio
import os
import subprocess
import sys
from mcp.server.fastmcp import FastMCP

root = Path(__file__).resolve().parents[1]
blender = os.environ.get(
    "BLENDER", str(Path.home() / ".local/opt/blender-4.5.3-linux-x64/blender")
)
server = FastMCP("Thornhold Blender")


def run(*args):
    result = subprocess.run(
        [
            blender,
            "-b",
            "--factory-startup",
            "--disable-autoexec",
            "-t",
            "4",
            "--python-exit-code",
            "1",
            *args,
        ],
        cwd=root,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        timeout=180,
    )
    if result.returncode:
        raise RuntimeError(result.stdout[-2400:])
    return result.stdout[-1600:]


@server.tool()
def inspect_imp_demon(source: bool = False) -> str:
    """Inspect the reference Demon's GLB or Blender scene, including actions and mesh counts."""
    load = (
        "bpy.ops.wm.open_mainfile(filepath=os.path.abspath('art/imp-demon/source.blend'))"
        if source
        else "bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.abspath('art/imp-demon/model.glb'))"
    )
    return run(
        "--python-expr",
        f"""import bpy, os
{load}
print('Blender', bpy.app.version_string)
print('polygons', sum(len(m.polygons) for m in bpy.data.meshes))
print('bones', sum(len(a.bones) for a in bpy.data.armatures))
print('actions', [(a.name, list(a.frame_range)) for a in bpy.data.actions])
print('objects', list(bpy.data.objects.keys()))""",
    )


@server.tool()
def build_imp_demon() -> str:
    """Rebuild the reference Demon's .blend and GLB from the project's Blender script."""
    return run("--python", "tools/build_imp_demon.py")


async def call(tool):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    params = StdioServerParameters(
        command=sys.executable, args=[str(Path(__file__).resolve())]
    )
    async with stdio_client(params) as streams, ClientSession(*streams) as client:
        await client.initialize()
        result = await client.call_tool(
            "inspect_imp_demon" if tool == "source" else tool,
            {"source": True} if tool == "source" else {},
        )
        print(result.content[0].text)
        if result.isError:
            sys.exit(1)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        asyncio.run(call(sys.argv[1]))
    else:
        server.run(transport="stdio")
