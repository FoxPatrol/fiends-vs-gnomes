"""Makes one raw sound with ElevenLabs, outside the repository: its terms forbid sharing raw output as files.

  python3 eleven.py fiend-roar "Huge beast roars once in a stone cave" --seconds 2
"""
import argparse
import http.client
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

KEY = Path.home() / '.config/elevenlabs.key'
OUT = Path.home() / '.sfx-skill/elevenlabs'
# shortcut: MP3 works on every plan, switch to wav_48000 if the user's plan has it and highs sound dull
URL = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128'
CREDITS_PER_SECOND = 40

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument('name', help='file name in kebab-case, a take number is added')
parser.add_argument('prompt')
parser.add_argument('--seconds', type=float, required=True, help='0.5 to 30')
parser.add_argument('--influence', type=float, default=0.3, help='0 (free) to 1 (follows the prompt)')
parser.add_argument('--loop', action='store_true')
args = parser.parse_args()
if not re.fullmatch(r'[a-z0-9-]+', args.name):
    parser.error('name: use only a-z, 0-9 and -')
if not args.prompt.strip():
    parser.error('prompt: describe the sound')
if not 0.5 <= args.seconds <= 30:
    parser.error('--seconds: use 0.5 to 30')
if not 0 <= args.influence <= 1:
    parser.error('--influence: use 0 to 1')
if not KEY.is_file():
    sys.exit(f'No key: the user must save their ElevenLabs API key in {KEY}')

OUT.mkdir(parents=True, exist_ok=True)  # before the call, so a paid sound always has a place to go
request = urllib.request.Request(URL, method='POST', headers={
    'xi-api-key': KEY.read_text().strip(), 'Content-Type': 'application/json'}, data=json.dumps({
        'text': args.prompt, 'duration_seconds': args.seconds, 'prompt_influence': args.influence,
        'loop': args.loop, 'model_id': 'eleven_text_to_sound_v3'}).encode())
try:
    with urllib.request.urlopen(request, timeout=120) as response:
        audio = response.read()
except urllib.error.HTTPError as error:
    sys.exit(f'ElevenLabs refused ({error.code}): {error.read().decode(errors="replace")[:500]}')
except (OSError, http.client.HTTPException) as error:
    sys.exit(f'ElevenLabs not reached: {error}')
if not audio:
    sys.exit('ElevenLabs sent an empty file')

take = 1
while True:
    file = OUT / f'{args.name}_{take}.mp3'
    try:
        with file.open('xb') as out:  # never writes over another take
            out.write(audio)
        break
    except FileExistsError:
        take += 1
print(f'{file} (about {args.seconds * CREDITS_PER_SECOND:.0f} credits)')
print(f'Import: sfx.py samples --add {OUT} --pack elevenlabs --licence other --author ElevenLabs '
      '--page https://elevenlabs.io/creative-terms')
