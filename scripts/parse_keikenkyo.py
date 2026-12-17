import re, json, sys, html as ihtml

def text_lines(path):
    raw = open(path, 'rb').read()
    for enc in ('utf-8', 'shift_jis', 'euc_jp'):
        try:
            h = raw.decode(enc); break
        except Exception: continue
    title = ''
    m = re.search(r'<title>(.*?)</title>', h, flags=re.S)
    if m: title = ihtml.unescape(re.sub(r'\s+', ' ', m.group(1))).strip()
    t = re.sub(r'<script.*?</script>', '', h, flags=re.S)
    t = re.sub(r'<style.*?</style>', '', t, flags=re.S)
    txt = ihtml.unescape(re.sub(r'<[^>]+>', '\n', t)).replace('\xa0', ' ')
    return title, [l.strip() for l in txt.split('\n') if l.strip()]

def parse(path, pdid):
    title, lines = text_lines(path)
    name = title.split('|')[0].strip()
    rec = {'pdid': pdid, 'name': name, 'sourceUrl': f'https://www.keikenkyo.or.jp/office/details.html?pdid={pdid}'}
    def after(label, pred=None, skip=0):
        for i, l in enumerate(lines):
            if l == label:
                j = i + 1 + skip
                while j < len(lines):
                    if pred is None or pred(lines[j]): return lines[j]
                    j += 1
                return ''
        return ''
    # 所在地（移転案内など先行する同名見出しがあるため、〒が続く箇所を探す）
    for i, l in enumerate(lines):
        if l == '所在地' and i + 1 < len(lines):
            m = re.match(r'〒(\d{3}-\d{4})', lines[i+1])
            if m:
                rec['postalCode'] = m.group(1)
                # address = first following line that is not all-hiragana kana
                for k in range(i+2, min(i+5, len(lines))):
                    if not re.fullmatch(r'[\u3040-\u309f\s　]+', lines[k]):
                        rec['address'] = lines[k]; break
                break
    tel = after('TEL', lambda s: re.fullmatch(r'[\d\-()（）]+', s.replace(' ', '')) and re.search(r'\d{2,4}-\d{2,4}-\d{4}', s))
    rec['phone'] = tel
    rec['fax'] = after('FAX', lambda s: re.search(r'\d{2,4}-\d{2,4}-\d{4}', s) is not None)
    # 業務受付時間: lines between label and next known label
    for i, l in enumerate(lines):
        if l == '業務受付時間':
            parts = []
            for k in range(i+1, min(i+5, len(lines))):
                if re.search(r'\d{1,2}:\d{2}', lines[k]): parts.append(lines[k])
                else: break
            rec['hours'] = '、'.join(parts)
            break
    rec['holidays'] = after('休業日')
    # 管轄区域
    plates = []
    for i, l in enumerate(lines):
        if l == f'{name}の管轄区域':
            k = i + 1
            # skip header words
            while k < len(lines) and lines[k] in ('ナンバー', '管轄区域'): k += 1
            while k < len(lines):
                if lines[k].startswith('・') and plates:
                    plates[-1]['jurisdictionText'] += lines[k]
                    k += 1
                    continue
                if 'アクセス' in lines[k]: break
                if k + 1 >= len(lines): break
                plate, jur = lines[k], lines[k+1]
                if 'アクセス' in jur: break
                if not jur or ('・' not in jur and not re.search(r'([市区町村郡]|全域)$', jur)): break
                plates.append({'plate': plate, 'jurisdictionText': jur})
                k += 2
            break
    rec['plates'] = plates
    return rec

if __name__ == '__main__':
    print(json.dumps(parse(sys.argv[1], int(sys.argv[2])), ensure_ascii=False, indent=1))
