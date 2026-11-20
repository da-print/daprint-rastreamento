#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Converte Ordens de Producao (PDF do ERP atual - D&A PRINT) para a planilha de
import de fichas tecnicas do PCP (mesmas colunas do "Modelo Excel" da aba Fichas).

Uso:
    python importar_fichas_op.py <pasta_ou_arquivos.pdf...> [-o saida.xlsx]

Depende de: pypdf, openpyxl.
NAO vincula matéria-prima (grava o nome em "Substrato" como texto; o vinculo da
MP e feito manualmente na aba Matérias-primas, conforme decidido).
"""
import os, re, sys, glob, argparse
from pypdf import PdfReader
from openpyxl import Workbook

# ============================================================================
# DE-PARA DE GRUPOS (EDITAVEL) — token abreviado do ERP -> nome do grupo no PCP.
# O nome do lado direito precisa bater com o grupo em Maquinas (nome ou display).
# ============================================================================
def map_grupo(token):
    t = re.sub(r'\s+', ' ', token.strip().upper())
    if 'VOREY' in t or 'BROTECH' in t: return 'CORTE BROTECH / VOREY'
    if t.startswith('FLEXO 250'):      return 'FLEXO 250'
    if t.startswith('FLEXO 350'):      return 'FLEXO 350'
    if t.startswith('FLEXO'):          return 'FLEXO ' + (re.search(r'(\d+)', t).group(1) if re.search(r'(\d+)', t) else '')
    if t.startswith('DIG'):            return 'DIGITAL'
    if t.startswith('BATID'):          return 'BATIDA'
    if t.startswith('REV'):            return 'REVISORAS'
    if 'VERNIZ' in t:                  return ('__ACAB__', 'V')
    if 'LAMINA' in t:                  return ('__ACAB__', 'L')
    return None  # desconhecido -> sai cru na planilha; o import avisa "grupo desconhecido"

COLUNAS = ['Código','Descrição','Substrato','Larg. substrato','Larg. etiqueta',
           'Alt. etiqueta','Gap','Cores','Conversões','Roteiro']

# --------------------------------------------------------------------------
def num(s):
    """'1.328,89'->1328.89 ; '1.000'->1000 ; '222'->222 ; '190,0000'->190 ; '4,5375'->4.5375"""
    if s is None: return None
    s = s.strip()
    if ',' in s:                                   # virgula = decimal; ponto = milhar
        s = s.replace('.', '').replace(',', '.')
    elif re.fullmatch(r'\d{1,3}(\.\d{3})+', s):    # 1.000 / 8.000 = milhar (sem decimal)
        s = s.replace('.', '')
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v == int(v) else round(v, 4)

def fnum(v):
    if v is None: return ''
    return int(v) if float(v) == int(v) else v

def limpa(s):
    # remove caracteres de substituicao de acentos e normaliza espacos
    return re.sub(r'\s+', ' ', (s or '').replace('�', '')).strip()

def busca(txt, pat, grp=1, flags=0):
    m = re.search(pat, txt, flags)
    return m.group(grp) if m else None

# --------------------------------------------------------------------------
def parse_op(txt):
    f = {}
    # Codigo PA + descricao (linha "Produto PA... /Rev. N  - [cod int -] DESCRICAO")
    f['codigo'] = busca(txt, r'Produto\s+(PA\d+)')
    linha_prod = busca(txt, r'Produto\s+PA\d+/Rev\.?\s*\d+\s*-\s*([^\n]+)') or ''
    desc = limpa(linha_prod)
    desc = re.sub(r'^[0-9A-Z]{3,}\.[0-9A-Z]+\s*-\s*', '', desc)  # tira codigo interno tipo 0IF590.P0000 -
    f['descricao'] = desc

    f['larg_etiq'] = num(busca(txt, r'\bLargura\s+([\d.,]+)'))
    f['alt_etiq']  = num(busca(txt, r'\bAltura\s+([\d.,]+)'))
    f['gap']       = num(busca(txt, r'Intervalo entre Repeti[^\d]+([\d.,]+)'))
    f['larg_sub']  = num(busca(txt, r'Larg\.?\s*Material Produ[^\d]+([\d.,]+)'))
    f['carreiras'] = num(busca(txt, r'(?<!entre )Carreiras Produ[^\d]+([\d.,]+)')) or 1

    # Unidade da OP + rotulos por rolo -> conversoes
    um = busca(txt, r'Qtde\.?\s*OP\s+[\d.,]+\s*/\s*(\w+)')
    rolo = num(busca(txt, r'tulos por ROLO\s+([\d.,]+)'))
    conv = ['UN:1', 'MI:1000']
    if um and um.upper() not in ('UN', 'MI'):
        conv.append(um.upper() + ':1')
    if rolo: conv.append('ROLO:' + str(fnum(rolo)))
    f['conv'] = ';'.join(conv)

    # CORES: conta linhas de impressao (ignora VERNIZ/LAMINACAO); detecta acabamentos
    bloco_cores = ''
    m = re.search(r'\bCORES\b(.*?)\bMATERIAIS', txt, re.S)
    if m: bloco_cores = m.group(1)
    cores = 0
    tem_verniz = tem_lamina = False
    for ln in bloco_cores.splitlines():
        if not re.match(r'\s*\d+\s+\S', ln):   # so linhas "N PROCESSO ..."
            continue
        U = ln.upper()
        if 'VERNIZ' in U: tem_verniz = True
        elif 'LAMINA' in U: tem_lamina = True
        else: cores += 1
    if re.search(r'Tipo de Verniz', txt): tem_verniz = True
    if re.search(r'Tem Filme de Lamina[^\n]*SIM', txt): tem_lamina = True
    f['cores'] = cores or 1
    f['verniz'] = tem_verniz
    f['lamina'] = tem_lamina

    # Substrato: MP da estrutura que NAO e filme de laminacao / verniz / ribbon
    f['substrato'] = ''
    m = re.search(r'MATERIAIS.*?\bROTEIRO', txt, re.S)
    bloco_mat = m.group(0) if m else txt
    for mm in re.finditer(r'MP\d+\s*-\s*([^\n]+)', bloco_mat):
        nome = limpa(mm.group(1))
        U = nome.upper()
        if any(k in U for k in ('LAMINA', 'FILME', 'VERNIZ', 'RIBBON')):
            continue
        nome = re.sub(r'\s*-\s*\d+\s*MM.*$', '', nome, flags=re.I)  # tira "- 222MM (Fxxx)"
        nome = re.sub(r'\s*\([^)]*\)\s*$', '', nome).strip()
        f['substrato'] = nome
        break

    # Roteiro (linha apos "SEM PROGRAMA...")
    rot_line = busca(txt, r'SEM PROGRAMA\S*\s*\r?\n\s*([^\n]+)') or ''
    f['roteiro_raw'] = limpa(rot_line)
    return f

def monta_roteiro(f):
    tokens = [t for t in re.split(r'\s*\+\s*', f['roteiro_raw']) if t.strip()]
    etapas = []          # (grupo, is_impressao)
    acab = ''
    if f['verniz']: acab += 'V'
    if f['lamina']: acab += 'L'
    for tk in tokens:
        g = map_grupo(tk)
        if isinstance(g, tuple):   # acabamento citado no roteiro
            if g[1] not in acab: acab += g[1]
            continue
        if g is None:
            etapas.append((tk.strip() + ' (?)', False)); continue
        is_imp = g.startswith('FLEXO') or g == 'DIGITAL'
        etapas.append((g, is_imp))
    carr = fnum(f['carreiras'])
    partes = []
    acab_usado = False
    for grupo, is_imp in etapas:
        seg = '%s:%s' % (grupo, carr)
        if is_imp and acab and not acab_usado:
            seg += ':' + acab; acab_usado = True
        elif grupo == 'BATIDA':
            seg += ':1'        # repeticoes default (ajustar na ficha)
        partes.append(seg)
    return ';'.join(partes)

def linha_planilha(f):
    return [f.get('codigo') or '', f.get('descricao') or '', f.get('substrato') or '',
            fnum(f.get('larg_sub')), fnum(f.get('larg_etiq')), fnum(f.get('alt_etiq')),
            fnum(f.get('gap')), fnum(f.get('cores')), f.get('conv') or '', monta_roteiro(f)]

# --------------------------------------------------------------------------
def coleta_pdfs(args):
    out = []
    for a in args:
        if os.path.isdir(a): out += sorted(glob.glob(os.path.join(a, '*.pdf')))
        elif a.lower().endswith('.pdf'): out.append(a)
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('entradas', nargs='+')
    ap.add_argument('-o', '--saida', default='fichas_import.xlsx')
    a = ap.parse_args()
    pdfs = coleta_pdfs(a.entradas)
    if not pdfs:
        print('Nenhum PDF encontrado.'); sys.exit(1)
    wb = Workbook(); ws = wb.active; ws.title = 'Fichas'
    ws.append(COLUNAS)
    vistos = set()
    for p in pdfs:
        try:
            r = PdfReader(p)
            txt = '\n'.join((pg.extract_text() or '') for pg in r.pages)
            f = parse_op(txt)
            if not f.get('codigo'):
                print('  [SEM CODIGO] %s' % os.path.basename(p)); continue
            if f['codigo'] in vistos:
                print('  [DUPLICADO] %s (%s)' % (f['codigo'], os.path.basename(p))); continue
            vistos.add(f['codigo'])
            ln = linha_planilha(f)
            ws.append(ln)
            print('  OK  %s | %s | cores=%s | rot=%s' % (ln[0], ln[1][:40], ln[7], ln[9]))
        except Exception as e:
            print('  [ERRO] %s: %s' % (os.path.basename(p), e))
    wb.save(a.saida)
    print('\nPlanilha gerada: %s (%d fichas)' % (a.saida, len(vistos)))

if __name__ == '__main__':
    main()
