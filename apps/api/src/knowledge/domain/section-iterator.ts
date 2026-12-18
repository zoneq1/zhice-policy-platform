import { SectionNode } from './section-composite';

export interface SectionIterator {
  hasNext(): boolean;
  next(): SectionNode;
}

/**
 * GoF Iterator：深度优先、先序访问章节。
 * 检索索引只依赖 hasNext/next，不接触 Composite 内部的 children 数组。
 */
export class DepthFirstSectionIterator implements SectionIterator {
  private readonly stack: SectionNode[] = [];

  constructor(root: SectionNode) {
    this.pushChildren(root);
  }

  hasNext(): boolean {
    return this.stack.length > 0;
  }

  next(): SectionNode {
    const node = this.stack.pop();
    if (!node) throw new RangeError('章节迭代器已到末尾');
    this.pushChildren(node);
    return node;
  }

  private pushChildren(node: SectionNode): void {
    const children = node.sectionChildren();
    for (let index = children.length - 1; index >= 0; index -= 1) {
      this.stack.push(children[index]);
    }
  }
}

export function collectSections(root: SectionNode): SectionNode[] {
  const iterator = new DepthFirstSectionIterator(root);
  const result: SectionNode[] = [];
  while (iterator.hasNext()) result.push(iterator.next());
  return result;
}
