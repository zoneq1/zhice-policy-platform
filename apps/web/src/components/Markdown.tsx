import ReactMarkdown, { type Components } from 'react-markdown';
import { Children, isValidElement, type ReactNode } from 'react';

function plainText(children: ReactNode): string {
  return Children.toArray(children)
    .map((child) => {
      if (typeof child === 'string' || typeof child === 'number') return String(child);
      if (isValidElement<{ children?: ReactNode }>(child)) return plainText(child.props.children);
      return '';
    })
    .join('');
}

export function sectionId(title: string): string {
  return `section-${title.trim().replace(/\s+/g, '-')}`;
}

export function withCitationLinks(content: string): string {
  return content.replace(/\[(\d+)\]/g, '[[$1]](#cite-$1)');
}

function makeHeading(level: 2 | 3 | 4) {
  return function Heading({ children }: { children?: ReactNode }) {
    const text = plainText(children);
    const Tag = (`h${level}`) as 'h2' | 'h3' | 'h4';
    return (
      <Tag id={sectionId(text)} className={`md-h md-h${level}`}>
        {children}
      </Tag>
    );
  };
}

interface MarkdownProps {
  children: string;
  onCitation?: (index: number) => void;
  className?: string;
}

export function Markdown({ children, onCitation, className = '' }: MarkdownProps) {
  const components: Components = {
    h1: ({ children: value }) => <h1 className="md-h md-h2">{value}</h1>,
    h2: makeHeading(2),
    h3: makeHeading(3),
    h4: makeHeading(4),
    a: ({ href, children: value }) => {
      if (href?.startsWith('#cite-')) {
        const index = Number(href.slice('#cite-'.length));
        return (
          <button
            type="button"
            className="cite-ref"
            onClick={() => onCitation?.(index)}
            aria-label={`查看第 ${index} 条依据`}
          >
            [{index}]
          </button>
        );
      }
      if (href?.startsWith('http')) {
        return (
          <a href={href} target="_blank" rel="noreferrer">
            {value}
          </a>
        );
      }
      return <a href={href}>{value}</a>;
    },
  };
  return (
    <div className={`markdown ${className}`.trim()}>
      <ReactMarkdown components={components}>{children}</ReactMarkdown>
    </div>
  );
}
