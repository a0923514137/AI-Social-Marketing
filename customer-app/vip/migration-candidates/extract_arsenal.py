"""Extract only Arsenal COPY data from a trusted local pg_dump.
Usage: python extract_arsenal.py data.sql arsenal-import.sql
Output contains password hashes: keep local, never commit.
"""
import argparse
import re
from pathlib import Path

EXPECTED = {
    'vip_passwords': {'month', 'hash', 'enabled', 'version'},
    'vip_resources': {'id', 'title', 'content', 'published', 'category'},
}
HEADER = re.compile(r'^COPY (?:"public"|public)\.(?:"(vip_passwords|vip_resources)"|(vip_passwords|vip_resources)) \(([^)]+)\) FROM stdin;$')

def extract(source):
    blocks = {}
    active = None
    for raw in source:
        line = raw.rstrip('\r\n')
        if active is not None:
            if line == r'\.':
                active = None
            elif active in EXPECTED:
                if len(line.split('\t')) != len(EXPECTED[active]):
                    raise ValueError('Invalid COPY field count')
                blocks[active][1].append(line)
            continue
        match = HEADER.fullmatch(line)
        if match:
            name = match[1] or match[2]
            columns = [c.strip().strip('"') for c in match[3].split(',')]
            if name in blocks or len(columns) != len(EXPECTED[name]) or set(columns) != EXPECTED[name]:
                raise ValueError('Duplicate or unexpected COPY columns')
            blocks[name] = (columns, [])
            active = name
        elif line.startswith('COPY ') and line.endswith(' FROM stdin;'):
            active = 'ignored'
    if active is not None or set(blocks) != set(EXPECTED):
        raise ValueError('Missing or incomplete COPY blocks; INSERT-format dumps are not supported')
    if not blocks['vip_passwords'][1]:
        raise ValueError('No password records')
    output = ['BEGIN;', 'LOCK TABLE public.vip_passwords, public.vip_resources IN ACCESS EXCLUSIVE MODE;',
              "DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.vip_passwords) OR EXISTS (SELECT 1 FROM public.vip_resources) THEN RAISE EXCEPTION 'Target must be empty'; END IF; END $$;"]
    for name, (columns, rows) in blocks.items():
        output.append('COPY public.' + name + ' (' + ', '.join(columns) + ') FROM stdin;')
        output.extend(rows)
        output.append(r'\.')
        output.append("DO $$ BEGIN IF (SELECT count(*) FROM public." + name + ") <> " + str(len(rows)) + " THEN RAISE EXCEPTION 'Row count mismatch'; END IF; END $$;")
    output.append('COMMIT;')
    return '\n'.join(output)+'\n', {name:len(v[1]) for name,v in blocks.items()}

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with args.source.open(encoding='utf-8-sig') as f:
        sql, counts = extract(f)
    with args.output.open('x', encoding='utf-8', newline='\n') as f:
        f.write(sql)
    print(counts)
