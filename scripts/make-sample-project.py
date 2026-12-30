#!/usr/bin/env python3
"""Write projects/body-tracking.sb3, the sample project of the manual.

A ball follows the right wrist of the person in the camera, and hides while
the wrist is not found (nobody is in view, or the wrist is out of view).

Usage: python3 scripts/make-sample-project.py [extension URL] [output file]
"""
import hashlib
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTENSION_URL = sys.argv[1] if len(sys.argv) > 1 else \
    'https://asondemita.github.io/xcx-ai-body/dist/aiBody.mjs'
OUTPUT = sys.argv[2] if len(sys.argv) > 2 else \
    os.path.join(ROOT, 'projects', 'body-tracking.sb3')

# Landmark number of the right wrist in the part menu.
RIGHT_WRIST = '16'

BACKDROP = ('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" '
            'viewBox="0 0 480 360"></svg>')
BALL = ('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60">'
        '<circle cx="30" cy="30" r="27" fill="#fdd835" stroke="#f57f17" stroke-width="3"/>'
        '<path d="M8 22Q30 34 52 22M8 38Q30 26 52 38" fill="none" stroke="#f57f17" '
        'stroke-width="3" stroke-linecap="round"/>'
        '<ellipse cx="21" cy="14" rx="7" ry="4" fill="#ffffff" opacity="0.7"/>'
        '</svg>')


def costume(name, svg, center):
    asset_id = hashlib.md5(svg.encode('utf-8')).hexdigest()
    return {
        'name': name,
        'bitmapResolution': 1,
        'dataFormat': 'svg',
        'assetId': asset_id,
        'md5ext': asset_id + '.svg',
        'rotationCenterX': center[0],
        'rotationCenterY': center[1]
    }, (asset_id + '.svg', svg)


def block(opcode, parent=None, next_=None, inputs=None, fields=None, **extra):
    data = {
        'opcode': opcode,
        'next': next_,
        'parent': parent,
        'inputs': inputs or {},
        'fields': fields or {},
        'shadow': False,
        'topLevel': False
    }
    data.update(extra)
    return data


def wrist_block(blocks, name, opcode, parent, fields=None):
    """A block of the extension about the right wrist, with its menu shadow."""
    blocks[name] = block(
        opcode, parent=parent,
        inputs={'PART': [1, name + '_part']},
        fields=fields)
    blocks[name + '_part'] = block(
        'aiBody_menu_posePartMenu', parent=name,
        fields={'posePartMenu': [RIGHT_WRIST, None]}, shadow=True)


def wrist_position(blocks, name, axis, parent):
    """A 「体の [右手首] の [axis]」 reporter."""
    wrist_block(blocks, name, 'aiBody_posePosition', parent, {'AXIS': [axis, None]})


# The detected points are shown from the start, so no block turns them on.
blocks = {
    'flag': block('event_whenflagclicked', next_='start', topLevel=True, x=40, y=40),
    'start': block('aiBody_startDetection', parent='flag', next_='forever'),
    'forever': block('control_forever', parent='start',
                     inputs={'SUBSTACK': [2, 'if']}),
    'if': block('control_if_else', parent='forever', inputs={
        'CONDITION': [2, 'found'],
        'SUBSTACK': [2, 'show'],
        'SUBSTACK2': [2, 'hide']
    }),
    'show': block('looks_show', parent='if', next_='goto'),
    'goto': block('motion_gotoxy', parent='show', inputs={
        'X': [3, 'wrist_x', [4, '0']],
        'Y': [3, 'wrist_y', [4, '0']]
    }),
    'hide': block('looks_hide', parent='if')
}
# 「体の [右手首] がみつかった」: the position blocks report empty while the
# wrist is out of view, even when the body itself is found.
wrist_block(blocks, 'found', 'aiBody_isPartFound', 'if')
wrist_position(blocks, 'wrist_x', 'x', 'goto')
wrist_position(blocks, 'wrist_y', 'y', 'goto')

backdrop, backdrop_file = costume('背景1', BACKDROP, (240, 180))
ball, ball_file = costume('ボール', BALL, (30, 30))

project = {
    'targets': [
        {
            'isStage': True,
            'name': 'Stage',
            'variables': {},
            'lists': {},
            'broadcasts': {},
            'blocks': {},
            'comments': {},
            'currentCostume': 0,
            'costumes': [backdrop],
            'sounds': [],
            'volume': 100,
            'layerOrder': 0,
            'tempo': 60,
            'videoTransparency': 50,
            'videoState': 'on',
            'textToSpeechLanguage': None
        },
        {
            'isStage': False,
            'name': 'ボール',
            'variables': {},
            'lists': {},
            'broadcasts': {},
            'blocks': blocks,
            'comments': {},
            'currentCostume': 0,
            'costumes': [ball],
            'sounds': [],
            'volume': 100,
            'layerOrder': 1,
            'visible': True,
            'x': 0,
            'y': 0,
            'size': 100,
            'direction': 90,
            'draggable': False,
            'rotationStyle': 'all around'
        }
    ],
    'monitors': [],
    'extensions': ['aiBody'],
    'extensionURLs': [['aiBody', EXTENSION_URL]],
    'meta': {'semver': '3.0.0', 'vm': '0.2.0', 'agent': ''}
}

os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
with zipfile.ZipFile(OUTPUT, 'w', zipfile.ZIP_DEFLATED) as archive:
    # Fixed dates keep the file identical from run to run.
    def write(name, text):
        archive.writestr(zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)), text)
    write('project.json', json.dumps(project, ensure_ascii=False))
    write(*backdrop_file)
    write(*ball_file)
print('wrote', OUTPUT)
