"""Extract Section 4 (20 canonical fields) from the Architecture doc."""
import docx
import sys

doc = docx.Document('/app/Gnanova_RERA_OS_Architecture.docx')

# Dump all paragraphs and tables in order
all_text = []
for element in doc.element.body:
    tag = element.tag.split('}')[1]
    if tag == 'p':
        p_text = ''.join(node.text or '' for node in element.iter() if node.tag.endswith('}t'))
        all_text.append(('P', p_text))
    elif tag == 'tbl':
        rows = []
        for row in element.iter():
            if row.tag.endswith('}tr'):
                cells = []
                for cell in row.iter():
                    if cell.tag.endswith('}tc'):
                        cell_text = ''.join(node.text or '' for node in cell.iter() if node.tag.endswith('}t'))
                        cells.append(cell_text.strip())
                if cells:
                    rows.append(cells)
        all_text.append(('T', rows))

for kind, content in all_text:
    if kind == 'P':
        print(f"PARA: {content}")
    else:
        print("TABLE:")
        for r in content:
            print(f"  ROW: {r}")
