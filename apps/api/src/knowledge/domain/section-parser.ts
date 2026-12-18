import { SectionNode, TextBlock, countWords, sectionPath, type FlatSection } from './section-composite';
import { collectSections } from './section-iterator';

export interface ParsedDocument {
  root: SectionNode;
  wordCount: number;
}

const HEADING = /^(#{2,6})\s+(.+?)\s*#*\s*$/;

/**
 * 把 Markdown 标题与段落编译成章节组合树。
 * 二级及以上标题成为 SectionNode，正文段落成为 TextBlock；
 * 没有标题的纯文本会得到“全文”章节，因此导入 .txt 也能被统一处理。
 */
export function parseDocument(content: string, title: string): ParsedDocument {
  const lines = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const root = new SectionNode(title, 1);
  const stack: SectionNode[] = [root];
  let paragraph: string[] = [];
  let sawHeading = false;

  const ensureContainer = (): SectionNode => {
    if (stack.length === 1) {
      const overview = new SectionNode('全文', 2);
      root.add(overview);
      stack.push(overview);
      sawHeading = true;
    }
    return stack[stack.length - 1];
  };

  const flushParagraph = (): void => {
    const text = paragraph.join('\n').trim();
    paragraph = [];
    if (!text) return;
    ensureContainer().add(new TextBlock(text));
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const heading = HEADING.exec(line.trim());
    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      const headingTitle = heading[2].trim();
      while (stack.length > 1 && stack[stack.length - 1].level >= level) stack.pop();
      const node = new SectionNode(headingTitle, level);
      stack[stack.length - 1].add(node);
      stack.push(node);
      sawHeading = true;
      continue;
    }
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      flushParagraph();
      continue;
    }
    if (line.trim() === '') {
      flushParagraph();
    } else {
      paragraph.push(line);
    }
  }
  flushParagraph();

  if (!sawHeading) {
    const all = content.trim();
    if (all) {
      const fallback = new SectionNode('全文', 2);
      fallback.add(new TextBlock(all));
      root.add(fallback);
    }
  }

  return { root, wordCount: root.getWordCount() };
}

export function flattenParsedSections(root: SectionNode): FlatSection[] {
  const sections = collectSections(root);
  let depthCursor = 0;
  return sections.map((node, index) => {
    const path = sectionPath(node);
    const depth = Math.max(0, path.length - 1);
    depthCursor = depth;
    void depthCursor;
    return { node, parent: node.parent, path, depth, orderIndex: index } as FlatSection & {
      orderIndex: number;
    };
  });
}

export function countDocumentWords(root: SectionNode): number {
  return countWords(root.getPlainText());
}
