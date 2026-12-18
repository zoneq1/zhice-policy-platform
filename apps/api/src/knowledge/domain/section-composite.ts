/**
 * GoF Composite（安全式）：SectionNode 是树枝，TextBlock 是树叶。
 * 浏览、统计字数与计算摘要时，调用方只依赖统一的 SectionComponent 接口，
 * 不需要判断面对的是一个章节还是一段正文。
 */
export abstract class SectionComponent {
  abstract getPlainText(): string;
  abstract getWordCount(): number;
}

export function countWords(text: string): number {
  const han = text.match(/[\p{Script=Han}]/gu)?.length ?? 0;
  const latin = text.match(/[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*/g)?.length ?? 0;
  return han + latin;
}

export class TextBlock extends SectionComponent {
  constructor(public readonly text: string) {
    super();
  }

  override getPlainText(): string {
    return this.text;
  }

  override getWordCount(): number {
    return countWords(this.text);
  }
}

export class SectionNode extends SectionComponent {
  readonly children: SectionComponent[] = [];
  parent: SectionNode | null = null;

  constructor(
    public readonly title: string,
    public readonly level: number,
  ) {
    super();
  }

  add(child: SectionComponent): void {
    if (child instanceof SectionNode) child.parent = this;
    this.children.push(child);
  }

  textBlocks(): TextBlock[] {
    return this.children.filter((child): child is TextBlock => child instanceof TextBlock);
  }

  sectionChildren(): SectionNode[] {
    return this.children.filter((child): child is SectionNode => child instanceof SectionNode);
  }

  get ownText(): string {
    return this.textBlocks()
      .map((block) => block.text)
      .join('\n\n');
  }

  override getPlainText(): string {
    return this.children
      .map((child) => (child instanceof SectionNode ? `${child.title}\n${child.getPlainText()}` : child.getPlainText()))
      .filter(Boolean)
      .join('\n\n');
  }

  override getWordCount(): number {
    return this.children.reduce((sum, child) => sum + child.getWordCount(), 0);
  }
}

export interface FlatSection {
  node: SectionNode;
  parent: SectionNode | null;
  path: string[];
  depth: number;
}

export function sectionPath(node: SectionNode): string[] {
  const path: string[] = [];
  let cursor: SectionNode | null = node;
  while (cursor && cursor.level >= 2) {
    path.unshift(cursor.title);
    cursor = cursor.parent;
  }
  return path;
}
