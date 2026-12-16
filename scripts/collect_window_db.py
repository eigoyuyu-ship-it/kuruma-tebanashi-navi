# 窓口DBの収集・生成スクリプト（2026-12-16 実施時のもの）。
# 作業ディレクトリ ~/workspace/window_db_work_20261216/ に取得済みHTMLがある前提。
# 出典と手順は window_db_collection_plan.md（設計フォルダ）を参照。
# -*- coding: utf-8 -*-
"""窓口DB データ生成: MLITポータル + 軽自動車検査協会 + 自治体マスター + N03郡対応
出力: offices.json / municipalities.json / build_stats.json"""
import re, json, csv, glob, struct, sys, os

CHECKED = '2026-12-16'
MASTER = '/home/hatch/workspace/municipal_master_20261214/code_mapping.csv'

# ---------- master ----------
master = {}          # code5 -> row
by_pref_name = {}    # (prefecture_name, name) -> row
by_name = {}         # name -> [rows]
prefs = {}           # pref_code -> pref_name
with open(MASTER, encoding='utf-8') as f:
    for row in csv.DictReader(f):
        master[row['code_5digit']] = row
        by_pref_name[(row['prefecture_name'], row['name'])] = row
        by_name.setdefault(row['name'], []).append(row)
        prefs[row['prefecture_code']] = row['prefecture_name']
pref_names = set(prefs.values())

# ---------- county map from N03 DBF ----------
def read_dbf_counties(path):
    data = open(path, 'rb').read()
    nrec = struct.unpack('<I', data[4:8])[0]
    hdr_len = struct.unpack('<H', data[8:10])[0]
    rec_len = struct.unpack('<H', data[10:12])[0]
    fields = []
    off = 32
    while data[off] != 0x0D:
        nm = data[off:off+11].split(b'\x00')[0].decode('ascii')
        fields.append((nm, data[off+16]))
        off += 32
    out = {}
    for i in range(nrec):
        rec = data[hdr_len + i*rec_len: hdr_len + (i+1)*rec_len]
        pos = 1; vals = {}
        for nm, flen in fields:
            vals[nm] = rec[pos:pos+flen].decode('shift_jis', errors='replace').strip()
            pos += flen
        county, code = vals.get('N03_003', ''), vals.get('N03_007', '')
        pref = vals.get('N03_001', '')
        if county and code:
            out.setdefault((pref, county), set()).add(code)
    return out

county_map = {}
# 自治体マスター側の既知のずれ: 北海道古宇郡泊村は N03 では 01403 だが、
# マスターには国後郡泊村の 01696 が「泊村」として収録され 01403 が無い。
# 窓口対応付けの目的に限り 01403 -> 01696 の別名として扱う（報告書に明記）。
CODE_ALIASES = {'01403': '01696'}
for dbf in glob.glob('/home/hatch/workspace/window_db_work_20261216/n03/dbf/*.dbf'):
    for k, v in read_dbf_counties(dbf).items():
        county_map.setdefault(k, set()).update(CODE_ALIASES.get(c, c) for c in v)
print('counties loaded:', len(county_map))

SHICHO = {
    '大島支庁': ['大島町', '利島村', '新島村', '神津島村'],
    '三宅支庁': ['三宅村', '御蔵島村'],
    '八丈支庁': ['八丈町', '青ヶ島村'],
    '小笠原支庁': ['小笠原村'],
}

NAME_ALIASES = {'板東市': '坂東市'}
def norm_name(s):
    s = s.replace('ヶ', 'ケ').replace('龍', '竜')
    return NAME_ALIASES.get(s, s)

by_pref_norm = {}
for (pn, nm), row in by_pref_name.items():
    by_pref_norm.setdefault((pn, norm_name(nm)), row)

def lookup_muni(pref_name, name):
    row = by_pref_name.get((pref_name, name))
    if row: return row
    return by_pref_norm.get((pref_name, norm_name(name)))

problems = []
def resolve_tokens(tokens, pref_name, owner):
    """管轄トークン列 -> マスターコード集合"""
    codes = set()
    for t in tokens:
        t = t.strip()
        if not t: continue
        m = re.fullmatch(r'(.+?[都道府県])全域', t)
        if m:
            pn = m.group(1)
            for c, row in master.items():
                if row['prefecture_name'] == pn: codes.add(c)
            continue
        m = re.fullmatch(r'(.+?)市全域', t)
        if m:
            row = lookup_muni(pref_name, m.group(1) + '市')
            if row: codes.add(row['code_5digit'])
            else: problems.append(f'{owner}: 市全域 unresolved {t} in {pref_name}')
            continue
        if t in SHICHO:
            for nm in SHICHO[t]:
                row = lookup_muni('東京都', nm)
                if row: codes.add(row['code_5digit'])
                else: problems.append(f'{owner}: shicho member missing {nm}')
            continue
        m = re.fullmatch(r'(?:(.+?[都道府県])のうち)?(.+)を除く全域', t)
        if m:
            base_pref = m.group(1) or pref_name
            # 除外側は「磯城郡のうち（三宅町、田原本町）」のような複合表記があり得るため、
            # 括弧対応の分割＋通常の解決規則で再帰的に展開する
            excluded = resolve_tokens(split_tokens(m.group(2)), base_pref, owner)
            for c, row in master.items():
                if row['prefecture_name'] == base_pref and c not in excluded: codes.add(c)
            continue
        m = re.fullmatch(r'(.+?郡)(?:のうち)?（(.+)）', t)
        if m:
            inner_all = m.group(2)
            mex = re.fullmatch(r'(.+?)を除く', inner_all.strip())
            if mex:
                members = set(county_map.get((pref_name, m.group(1)), set()))
                row = lookup_muni(pref_name, mex.group(1).strip())
                if row: members.discard(row['code_5digit'])
                else: problems.append(f'{owner}: paren exclusion unresolved {inner_all} in {pref_name}')
                if not members: problems.append(f'{owner}: paren county empty {m.group(1)} in {pref_name}')
                codes.update(members)
                continue
            for inner in inner_all.split('、'):
                row = lookup_muni(pref_name, inner.strip())
                if row: codes.add(row['code_5digit'])
                else: problems.append(f'{owner}: paren member unresolved {inner} in {pref_name}')
            continue
        if t.endswith('郡'):
            members = county_map.get((pref_name, t))
            if members:
                codes.update(members)
            else:
                problems.append(f'{owner}: county unresolved {t} in {pref_name}')
            continue
        row = lookup_muni(pref_name, t)
        if row: codes.add(row['code_5digit']); continue
        # 「○○郡A町」形式（郡名＋市区町村名の連結）
        gi = t.find('郡')
        if gi > 0:
            row = lookup_muni(pref_name, t[gi+1:])
            if row: codes.add(row['code_5digit']); continue
        problems.append(f'{owner}: token unresolved "{t}" in {pref_name}')
    return codes

def split_tokens(text):
    text = text.replace('(', '（').replace(')', '）')
    parts, depth, cur = [], 0, ''
    for ch in text:
        if ch == '（': depth += 1
        if ch == '）': depth -= 1
        if ch == '、' and depth == 0:
            parts.append(cur); cur = ''
        else: cur += ch
    if cur: parts.append(cur)
    return [p.strip() for p in parts if p.strip()]

def guess_prefecture(tokens, fallback_names):
    """トークンの多数決で都道府県を推定"""
    votes = {}
    for t in tokens:
        base = re.sub(r'（.+）', '', t)
        base = base.replace('全域', '')
        for cand in [base, base + '県']:
            for row in by_name.get(cand, []):
                votes[row['prefecture_name']] = votes.get(row['prefecture_name'], 0) + 1
        m = re.fullmatch(r'(.+?)県全域', t)
        if m: votes[m.group(1) + '県'] = votes.get(m.group(1) + '県', 0) + 100
        if t in ('京都府全域', '大阪府全域'): votes[t[:3]] = votes.get(t[:3], 0) + 100
    for nm in fallback_names:
        for row in by_name.get(nm, []):
            votes[row['prefecture_name']] = votes.get(row['prefecture_name'], 0) + 1
    if not votes: return ''
    return max(votes.items(), key=lambda kv: kv[1])[0]

# ---------- MLIT ----------
mlit = json.load(open('/home/hatch/workspace/window_db_work_20261216/mlit_offices.json'))
print('mlit offices:', len(mlit))

# ---------- MLIT MAP page parsing ----------
FW_TRANS = str.maketrans('０１２３４５６７８９－', '0123456789-')
def page_text_lines(path):
    import html as ihtml
    raw = open(path, 'rb').read()
    h = None
    for enc in ('utf-8', 'shift_jis', 'euc_jp'):
        try: h = raw.decode(enc); break
        except Exception: continue
    if h is None: h = raw.decode('utf-8', errors='replace')
    h = h.translate(FW_TRANS)
    t = re.sub(r'<script.*?</script>', '', h, flags=re.S)
    t = re.sub(r'<style.*?</style>', '', t, flags=re.S)
    txt = ihtml.unescape(re.sub(r'<[^>]+>', '\n', t)).replace('\xa0', ' ')
    return [l.strip() for l in txt.split('\n') if l.strip()]

def parse_mlit_map(path, name_hint=''):
    if not os.path.exists(path): return {}
    lines = page_text_lines(path)
    out = {}
    start = 0
    if name_hint:
        for i, l in enumerate(lines):
            if name_hint in l:
                start = i
                break
    seg = lines[start:]
    for i, l in enumerate(seg):
        if l == '〒' and i + 2 < len(seg) + 1 and re.fullmatch(r'\d{3}-\d{4}', seg[i+1].strip() if i+1 < len(seg) else ''):
            out['postalCode'] = seg[i+1].strip()
            if i + 2 < len(seg): out['address'] = seg[i+2].strip()
            break
        m = re.search(r'〒\s?(\d{3}-\d{4})[\s　]*(.*)', l)
        if m:
            out['postalCode'] = m.group(1)
            rest = m.group(2).strip()
            if rest:
                out['address'] = rest
            else:
                # 住所が次の行にある形式
                for nxt in seg[i+1:i+3]:
                    if re.search(r'[都道府県市区町村]', nxt) and len(nxt) < 80:
                        out['address'] = nxt.strip()
                        break
            break
    if 'address' not in out:
        # 〒のない所在地一覧ページ: 名前の後にある住所らしい行を拾う
        for l in seg:
            if re.fullmatch(r'.{2,6}県.{1,10}[市区町村].{0,30}', l) and re.search(r'\d', l) and len(l) < 50:
                out['address'] = l.strip()
                break
    for i, l in enumerate(lines):
        if '受付時間' in l or '業務時間' in l or '開庁時間' in l:
            seg = l if re.search(r'\d{1,2}[:時]\d{0,2}', l) else (lines[i+1] if i+1 < len(lines) else '')
            if re.search(r'\d', seg): out['hours'] = seg.strip()
            break
    return out

# ---------- MLIT address fallback: 国土交通省「物流・自動車：問い合わせ先」一覧 ----------
CONTACT_URL = 'https://www.mlit.go.jp/jidosha/jidosha_tk9_000012.html'
contact_addr = {}
try:
    import html as _ih
    _h = open('/home/hatch/workspace/window_db_work_20261216/mlit_contact.html', encoding='utf-8').read()
    for _r in re.findall(r'<tr.*?</tr>', _h, flags=re.S):
        _cells = [_ih.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', c))).strip()
                  for c in re.findall(r'<td.*?</td>', _r, flags=re.S)]
        if len(_cells) >= 3 and re.fullmatch(r'\d{3}-\d{4}', _cells[1]):
            _nm = _cells[0].replace('\xa0', ' ').split(' ')[0].replace('神戸運輸監理部', '')
            contact_addr[_nm] = {'postalCode': _cells[1], 'address': _cells[2], 'source': CONTACT_URL}
except FileNotFoundError:
    pass
# 東北運輸局「登録自動車・軽二輪（窓口のご案内）」から八戸・青森（郵便番号なし）
try:
    _lines = page_text_lines('/home/hatch/workspace/window_db_work_20261216/tohoku_contact.html')
    for _i, _l in enumerate(_lines[:-1]):
        if _l in ('八戸自動車検査登録事務所', '青森運輸支局'):
            contact_addr.setdefault(_l, {'postalCode': '', 'address': _lines[_i+1],
                                         'source': 'https://wwwtb.mlit.go.jp/tohoku/jg/jg-sub28.html'})
except FileNotFoundError:
    pass
print('contact fallback offices:', len(contact_addr))

# ---------- slugs ----------
SLUG_OVERRIDES = {
    '東京': 'tokyo', '多摩': 'tama', 'なにわ': 'naniwa', '西三河': 'nishimikawa',
    '飛騨': 'hida', '湘南': 'shonan', '兵庫': 'hyogo', '厳原': 'izuhara',
    '奄美': 'amami', '宮古': 'miyako', '八重山': 'yaeyama', '筑豊': 'chikuho',
    '庄内': 'shonai', '相模': 'sagamihara', '京都南': 'kyoto-minami', '三河': 'mikawa',
    '陸運': 'okinawa', '沖縄': 'okinawa', '神戸': 'kobe',
}
NAME_SLUG_OVERRIDES = {'陸運事務所': 'okinawa'}
PREF_OVERRIDES = {'四日市自動車検査場': '三重県', '京都南自動車検査場': '京都府'}
def slug_base(place, pref_name):
    if place in SLUG_OVERRIDES: return SLUG_OVERRIDES[place]
    for cand in (place, place + '市', place + '区', place + '町'):
        row = lookup_muni(pref_name, cand)
        if row: return row['slug'].split('/')[-1]
    # 事務所名が都道府県名そのもの（宮城・愛知など）の場合は都道府県スラッグを使う
    if pref_name and place == re.sub(r'[都道府県]$', '', pref_name):
        for row in master.values():
            if row['prefecture_name'] == pref_name:
                return row['slug'].split('/')[0]
    for row in by_name.get(place, []):
        return row['slug'].split('/')[-1]
    return None

MLIT_SUFFIXES = ['自動車検査登録事務所', '自動車検査場', '運輸支局', '運輸事務所', '陸運事務所', '陸運部']
def mlit_place(name):
    for suf in MLIT_SUFFIXES:
        if name.endswith(suf): return name[:-len(suf)]
    return name

offices = []
reverse = {}   # code5 -> {'mlit': slug, 'keikenkyo': slug}
conflicts = []

def add_reverse(code, kind, slug, owner):
    ent = reverse.setdefault(code, {})
    if kind in ent and ent[kind] != slug:
        conflicts.append(f'{code} ({master[code]["prefecture_name"]}{master[code]["name"]}): {kind} {ent[kind]} vs {slug} ({owner})')
    else:
        ent[kind] = slug

for idx, o in enumerate(mlit):
    name = o['name']
    if name == '沖縄総合事務局運輸部':
        continue  # 運輸局等に準じ手続き窓口ではない（ポータルの注記どおり）
    tokens = split_tokens(o['jur']) if o['jur'] != '-' else []
    pref = guess_prefecture(tokens, [mlit_place(name)]) if tokens else PREF_OVERRIDES.get(name, '')
    codes = resolve_tokens(tokens, pref, name) if tokens else set()
    mp = parse_mlit_map(f'/home/hatch/workspace/window_db_work_20261216/mlitmap/{idx}.html', name)
    addr_source_override = ''
    if not mp.get('address') and name in contact_addr:
        fb = contact_addr[name]
        mp = {'postalCode': fb['postalCode'], 'address': fb['address']}
        if fb['address'] and not any(fb['address'].startswith(pn) for pn in pref_names):
            mp['address'] = (pref or '') + fb['address']
        addr_source_override = fb['source']
    place = mlit_place(name)
    base = NAME_SLUG_OVERRIDES.get(name) or slug_base(place, pref) or f'mlit-{idx}'
    slug = base
    note = ''
    if name in ('四日市自動車検査場', '京都南自動車検査場'):
        parent = '三重運輸支局' if name.startswith('四日市') else '京都運輸支局'
        note = f'登録手続きは行えません（{parent}で手続きします）。ポータルでは管轄は「-」とされています'
    rec = {
        'slug': slug, 'kind': 'mlit', 'name': name,
        'typeLabel': '運輸支局等（普通車）',
        'postalCode': mp.get('postalCode', ''), 'address': mp.get('address', ''),
        'phone': o['phone'], 'phoneLabel': '登録・検査手続き案内（ヘルプデスク）',
        'fax': '', 'hours': mp.get('hours', ''), 'holidays': '',
        'jurisdictionText': o['jur'], 'jurisdictionNote': note,
        'municipalityCodes': sorted(codes),
        'prefecture': pref,
        'sourceUrl': 'https://www.jidoushatouroku-portal.mlit.go.jp/jidousha/kensatoroku/list/index.html',
        'sourceName': '国土交通省 自動車検査登録総合ポータル',
        'locationSourceUrl': addr_source_override or (
            'https://wwwtb.mlit.go.jp/tohoku/yg/yg-sub5.html'
            if name in ('山形運輸支局', '庄内自動車検査登録事務所')
            else next((l for l in o['links'] if l.startswith('http')), '')
        ),
        'checkedDate': CHECKED,
    }
    offices.append(rec)
    for c in codes: add_reverse(c, 'mlit', slug, name)
print('mlit records:', len([o for o in offices if o["kind"] == "mlit"]))
json.dump({'offices': offices, 'problems': problems, 'conflicts': conflicts},
          open('/home/hatch/workspace/window_db_work_20261216/stage1.json', 'w'), ensure_ascii=False, indent=1)
print('problems so far:', len(problems))
for p in problems[:40]: print(' P:', p)

# ---------- keikenkyo ----------
sys.path.insert(0, '/home/hatch/workspace/window_db_work_20261216')
from parse_kei import parse as parse_kei_page

used_slugs = {o['slug'] for o in offices}
KEI_SUFFIXES = ['主管事務所', '事務所', '支所', '分室']
kei_count = 0
for pdid in range(1, 90):
    path = f'/home/hatch/workspace/window_db_work_20261216/kei/{pdid}.html'
    if not os.path.exists(path):
        problems.append(f'keikenkyo pdid={pdid}: page not fetched')
        continue
    r = parse_kei_page(path, pdid)
    name = r['name']
    address = r.get('address', '')
    pref = ''
    for pn in pref_names:
        if address.startswith(pn): pref = pn; break
    codes = set()
    jur_texts = []
    for pl in r.get('plates', []):
        jur_texts.append(pl['jurisdictionText'])
        toks = split_tokens(pl['jurisdictionText'].replace('・', '、'))
        # 「○○県のうち A、B を除く全域」が複数トークンに割れている場合は結合する
        merged, i = [], 0
        while i < len(toks):
            t = toks[i]
            if 'のうち' in t and '全域' not in t and '（' not in t:
                parts = [t]; i += 1
                while i < len(toks) and '全域' not in toks[i]:
                    parts.append(toks[i]); i += 1
                if i < len(toks): parts.append(toks[i]); i += 1
                merged.append('、'.join(parts))
            else:
                merged.append(t); i += 1
        toks = merged
        if not pref and toks:
            pref = guess_prefecture(toks, [])
        codes.update(resolve_tokens(toks, pref, name))
    place = name
    for suf in KEI_SUFFIXES:
        if name.endswith(suf): place = name[:-len(suf)]; break
    # 支所・分室は「○○事務所△△支所」の形: 場所名は最後の「事務所」より後ろ
    if '事務所' in place:
        place = place.rsplit('事務所', 1)[-1] or place
    base = slug_base(place, pref) or f'kei-{pdid}'
    slug = base if base not in used_slugs else base + '-kei'
    if slug in used_slugs: slug = f'{base}-kei-{pdid}'
    used_slugs.add(slug)
    type_label = '軽自動車検査協会'
    for suf in KEI_SUFFIXES:
        if name.endswith(suf): type_label = f'軽自動車検査協会 {suf}'; break
    rec = {
        'slug': slug, 'kind': 'keikenkyo', 'name': name,
        'typeLabel': type_label,
        'postalCode': r.get('postalCode', ''), 'address': address,
        'phone': r.get('phone', ''), 'phoneLabel': 'コールセンター',
        'fax': r.get('fax', ''), 'hours': r.get('hours', ''), 'holidays': r.get('holidays', ''),
        'jurisdictionText': '／'.join(jur_texts), 'jurisdictionNote': '',
        'plates': [pl['plate'] for pl in r.get('plates', [])],
        'municipalityCodes': sorted(codes),
        'prefecture': pref,
        'sourceUrl': r['sourceUrl'],
        'sourceName': '軽自動車検査協会 公式サイト',
        'locationSourceUrl': r['sourceUrl'],
        'checkedDate': CHECKED,
    }
    offices.append(rec)
    kei_count += 1
    for c in codes: add_reverse(c, 'keikenkyo', slug, name)
print('keikenkyo records:', kei_count)

# ---------- outputs ----------
for o in offices:
    if o.get('address'):
        o['address'] = o['address'].replace('−', '-').replace('―', '-')
    if o.get('postalCode'):
        o['postalCode'] = o['postalCode'].replace('−', '-')
offices.sort(key=lambda o: (o['kind'], o['slug']))
muni_out = []
for code, row in sorted(master.items()):
    ent = reverse.get(code, {})
    muni_out.append({
        'code': code, 'code6': row['code_6digit'],
        'prefecture': row['prefecture_name'], 'prefectureCode': row['prefecture_code'],
        'name': row['name'], 'nameKana': row['name_kana'], 'slug': row['slug'],
        'mlitOffice': ent.get('mlit', ''), 'keikenkyoOffice': ent.get('keikenkyo', ''),
    })
stats = {
    'officesTotal': len(offices),
    'mlitOffices': len([o for o in offices if o['kind'] == 'mlit']),
    'keikenkyoOffices': len([o for o in offices if o['kind'] == 'keikenkyo']),
    'municipalitiesTotal': len(muni_out),
    'withMlit': len([m for m in muni_out if m['mlitOffice']]),
    'withKeikenkyo': len([m for m in muni_out if m['keikenkyoOffice']]),
    'withBoth': len([m for m in muni_out if m['mlitOffice'] and m['keikenkyoOffice']]),
    'withNeither': len([m for m in muni_out if not m['mlitOffice'] and not m['keikenkyoOffice']]),
    'problems': problems, 'conflicts': conflicts,
}
json.dump(offices, open('/home/hatch/workspace/window_db_work_20261216/offices.json', 'w'), ensure_ascii=False, indent=1)
json.dump(muni_out, open('/home/hatch/workspace/window_db_work_20261216/municipalities.json', 'w'), ensure_ascii=False, indent=1)
json.dump(stats, open('/home/hatch/workspace/window_db_work_20261216/build_stats.json', 'w'), ensure_ascii=False, indent=1)
print(json.dumps({k: v for k, v in stats.items() if k not in ('problems', 'conflicts')}, ensure_ascii=False))
print('problems:', len(problems), 'conflicts:', len(conflicts))
