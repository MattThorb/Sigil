"""
Builds public/data/cofid-2021.json from the UK government's food composition tables
(McCance and Widdowson's "Composition of Foods Integrated Dataset" 2021, Open Government Licence).

You only need this if the source spreadsheet changes. The output is committed to the repo.

Usage (needs Python 3 and openpyxl):
  pip install openpyxl
  python scripts/build-foods.py path/to/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021.xlsx

Download: https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid
"""
import json
import os
import re
import sys

import openpyxl

# Our nutrient key -> CoFID column code. Values are per 100 g (per 100 ml for alcoholic drinks).
COLUMNS = [
    ('kcal', 'KCALS'), ('prot', 'PROT'), ('carb', 'CHO'), ('sugar', 'TOTSUG'), ('fibre', 'AOACFIB'),
    ('fat', 'FAT'), ('sat', 'SATFOD'), ('omega3', 'TOTn3PFOD'), ('salt', 'NA'), ('alcohol', 'ALCO'),
    ('lactose', 'LACT'), ('water', 'WATER'), ('potassium', 'K'), ('calcium', 'CA'), ('magnesium', 'MG'),
    ('iron', 'FE'), ('zinc', 'ZN'), ('iodine', 'I'), ('selenium', 'SE'), ('vitA', 'RETEQU'),
    ('vitD', 'VITD'), ('vitC', 'VITC'), ('folate', 'FOLT'), ('b12', 'VITB12'),
]
SHEETS = ['1.3 Proximates', '1.4 Inorganics', '1.5 Vitamins']


def num(v):
    """CoFID uses 'Tr' for trace (treat as 0), 'N' for not measured (unknown), brackets for estimates."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().strip('()')
    if s.lower() in ('tr', 'trace'):
        return 0.0
    try:
        return float(s)
    except ValueError:
        return None


def tidy(x):
    if x is None:
        return None
    if abs(x) >= 100:
        return round(x)
    if abs(x) >= 10:
        return round(x, 1)
    return round(x, 2)


def main(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    data = {}
    for name in SHEETS:
        rows = list(wb[name].iter_rows(values_only=True))
        codes = rows[1]
        for r in rows[3:]:
            if not r[0]:
                continue
            rec = data.setdefault(r[0], {'name': r[1], 'group': r[3]})
            for i, c in enumerate(codes):
                if c and i >= 7:
                    rec[c] = r[i]

    foods = []
    for code, rec in data.items():
        name = re.sub(r'\s+', ' ', str(rec['name'])).strip()
        if 'weighed with' in name.lower() or name.lower().startswith('milk, human'):
            continue
        values = []
        for key, col in COLUMNS:
            v = num(rec.get(col))
            if key == 'fibre' and v is None:
                nsp = num(rec.get('ENGFIB'))
                v = nsp * 1.33 if nsp is not None else None  # NSP -> AOAC (label) fibre, approx.
            if key == 'salt' and v is not None:
                v = v * 2.5 / 1000  # sodium mg -> salt g
            values.append(tidy(v))
        foods.append([code, name, rec['group']] + values)

    foods.sort(key=lambda f: f[1].lower())
    out = {
        'source': "McCance and Widdowson's Composition of Foods Integrated Dataset 2021 (Open Government Licence v3.0)",
        'keys': [k for k, _ in COLUMNS],
        'foods': foods,
    }
    dest = os.path.join(os.path.dirname(__file__), '..', 'public', 'data', 'cofid-2021.json')
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    with open(dest, 'w', encoding='utf-8') as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(foods)} foods -> {os.path.normpath(dest)}')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
