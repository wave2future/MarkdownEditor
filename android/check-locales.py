"""Check that Android's locale picker and translated resources agree."""
from pathlib import Path
from xml.etree import ElementTree

res = Path(__file__).resolve().parent / 'src' / 'main' / 'res'
tags = [item.attrib['{http://schemas.android.com/apk/res/android}name']
        for item in ElementTree.parse(res / 'xml/locales_config.xml').findall('locale')]
assert 'en' in tags and len(tags) == len(set(tags)), 'Missing English or duplicate locales'

# Android resource directories retain legacy language codes for Hebrew/Indonesian.
suffixes = {'en': '', 'he': '-iw', 'id': '-in', 'zh-Hans': '-b+zh+Hans',
            'zh-Hant': '-b+zh+Hant', 'pt-BR': '-pt-rBR'}
expected = {res / ('values' + suffixes.get(tag, '-' + tag)) / 'strings.xml' for tag in tags}
actual = set(res.glob('values*/strings.xml'))
assert actual == expected, actual ^ expected


def keys(path):
    entries = ElementTree.parse(path).findall('string')
    names = {entry.attrib['name'] for entry in entries}
    assert len(names) == len(entries), f'Duplicate names in {path}'
    for entry in entries:
        assert (entry.text or '').strip(), f"Missing translation for {entry.attrib['name']} in {path}"
    return names


base = keys(res / 'values/strings.xml')
for file in actual:
    mismatch = keys(file) ^ base
    assert not mismatch, f'Inconsistent keys in {file}: {mismatch}'
print(f'Android: {len(tags)} locales, {len(base)} translated strings each')
