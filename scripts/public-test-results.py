#!/usr/bin/env python3
"""Take people's details out of test results before they are published: this repository's releases are public.

The tests run against the live database, so some screens show the real team.
Usage: python3 scripts/public-test-results.py <results folder>
"""
import pathlib
import re
import sys

# Screens that list people.
PRIVATE_SCREENS = {
    'station-customers',
    'station-owners-admins',
    'station-reports-partners',
    'station-station-masters',
    'station-team',
}
EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[a-z]{2,}', re.I)
# Any Indian mobile number except the test ones, which start 90000 000.
PHONE = re.compile(r'(?<!\d)(?:\+?91[ -]?)?(?!90000 ?000)[6-9]\d{4}(?: \d{5}|\d{5})(?!\d)')
TOKEN = re.compile(r'eyJ[\w-]{10,}\.[\w-]+\.[\w-]+')
# The iPhone's whole system log: huge, and it repeats what the apps send and receive.
SYSTEM_LOG = 'device-simulator.log'

root = pathlib.Path(sys.argv[1])
for file in root.rglob(SYSTEM_LOG):
    file.unlink()
personal_steps = set()
for file in root.rglob('*'):
    if not file.is_file() or file.suffix not in {'.json', '.log', '.txt', '.xml', '.html'}:
        continue
    text = file.read_text(errors='replace')
    if file.parent.name == 'screen-hierarchy' and (EMAIL.search(text) or PHONE.search(text)):
        personal_steps.add(file.stem)
    clean = TOKEN.sub('[token]', PHONE.sub('[phone]', EMAIL.sub('[email]', text)))
    if clean != text:
        file.write_text(clean)

removed = [f for f in root.rglob('*.png') if f.stem in PRIVATE_SCREENS | personal_steps]
for file in removed:
    file.unlink()
print(f'Kept {len(removed)} pictures out of the published results.')
