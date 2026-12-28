from pathlib import Path
from docx import Document
from pptx import Presentation
import sys

src = Path(sys.argv[1])
out = Path(sys.argv[2])
out.parent.mkdir(parents=True, exist_ok=True)

if src.suffix.lower() == ".docx":
    doc = Document(src)
    lines = []
    body = doc.element.body
    for child in body.iterchildren():
        tag = child.tag.rsplit('}', 1)[-1]
        if tag == "p":
            text = "".join(child.itertext()).strip()
            if text:
                lines.append(text)
        elif tag == "tbl":
            lines.append("[表格]")
            for row in child.findall('.//{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tr'):
                cells = []
                for cell in row.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}tc'):
                    cells.append(" ".join("".join(p.itertext()).strip() for p in cell.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}p')).strip())
                lines.append(" | ".join(cells))
            lines.append("[/表格]")
    out.write_text("\n".join(lines), encoding="utf-8")
else:
    prs = Presentation(src)
    lines = [f"# {src.name} ({len(prs.slides)} slides)"]
    for i, slide in enumerate(prs.slides, 1):
        lines.append(f"\n## Slide {i}")
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False):
                text = "\n".join(p.text for p in shape.text_frame.paragraphs).strip()
                if text:
                    lines.append(text)
            if getattr(shape, "has_table", False):
                lines.append("[表格]")
                for row in shape.table.rows:
                    lines.append(" | ".join(cell.text.replace("\n", " ") for cell in row.cells))
            if getattr(shape, "has_chart", False):
                chart = shape.chart
                if chart.has_title and chart.chart_title.has_text_frame:
                    lines.append(f"[图表] {chart.chart_title.text_frame.text}")
        if slide.has_notes_slide and slide.notes_slide.notes_text_frame.text.strip():
            lines.append("[备注] " + slide.notes_slide.notes_text_frame.text.strip())
    out.write_text("\n".join(lines), encoding="utf-8")
print(out)
