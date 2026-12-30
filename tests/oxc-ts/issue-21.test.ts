import { parsers as oxcParsers } from '@prettier/plugin-oxc';
import type { Plugin } from 'prettier';

import {
  thisPlugin,
  braceStylePluginOptions,
  classnamesPluginOptions,
  getRange,
  testEach,
  testEquivalenceEach,
} from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'oxc-ts',
};

const noopPlugin: Plugin = {
  parsers: {
    'oxc-ts': oxcParsers['oxc-ts'],
  },
};

const input = `// leading comment
const a:   number   =   1;

export function Component({ items }: { items: Item[] }) {
  if (items.length > 0) {
    items.forEach((item) => {
      const style = {color:'red',
        fontSize:   12, nested: { a: 1 }};
      /* block
         comment */
      const element = <div className="flex   items-center"><span   title="t">{item.label}</span>
      </div>;
      const message = \`line1
  line2 \${  item.label  }
line3\`;
      render(   element ); // trailing comment
    });
  }
  return    null;
}
`;
const crlfInput = input.replace(/\n/g, '\r\n');
const tabInput = input.replace(/^(?: {2})+/gm, (indentation) =>
  '\t'.repeat(indentation.length / 2),
);

const equivalenceFixtures: Parameters<typeof testEquivalenceEach>[0] = [
  {
    name: 'range formatting without other plugins is the same as Prettier (1) - top-level statement',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'const a', '1;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (2) - nested object',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'const style', '}};'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (3) - nested JSX',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'const element', '</div>;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (4) - nested template literal',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'const message', 'line3`;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (5) - comments',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, '/* block', '// trailing comment'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (6) - starting and ending in the middle of a token',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'yle = {', 'nder('),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (7) - in the middle of a line',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'element )', 'element'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (8) - across nesting levels',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'items.forEach', 'null;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (9) - whole text',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      rangeStart: 0,
      rangeEnd: input.length,
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (10) - whole text except the last character',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      rangeStart: 0,
      rangeEnd: input.length - 1,
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (11) - whitespace only',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      rangeStart: input.indexOf('}};') + 3,
      rangeEnd: input.indexOf('/* block'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (12) - endOfLine: crlf',
    input: crlfInput,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      endOfLine: 'crlf',
      ...getRange(crlfInput, 'const style', '</div>;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (13) - endOfLine: auto',
    input: crlfInput,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      endOfLine: 'auto',
      ...getRange(crlfInput, 'const element', 'line3`;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (14) - useTabs: true',
    input: tabInput,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      useTabs: true,
      ...getRange(tabInput, 'const style', 'line3`;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (15) - printWidth: 40',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      printWidth: 40,
      ...getRange(input, 'const style', '</div>;'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (16) - cursor in the range',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'const element', '</div>;'),
      cursorOffset: input.indexOf('title'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (17) - cursor after the range',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', thisPlugin],
      ...getRange(input, 'const element', '</div>;'),
      cursorOffset: input.indexOf('null'),
    },
  },
  {
    name: 'range formatting without other plugins is the same as Prettier (18) - a plugin that changes nothing',
    input,
    options: {
      plugins: ['@prettier/plugin-oxc', noopPlugin, thisPlugin],
      ...getRange(input, 'const style', 'line3`;'),
    },
  },
];

testEquivalenceEach(equivalenceFixtures, options);

const jsxInput = `export function Component({ items }: { items: Item[] }) {
  if (items.length > 0) {
    items.forEach((item) => {
      if (item.visible) {
        const element = <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm"><span className="text-sm font-medium">{item.label}</span></div>;
        const message = \`line1
  line2
line3\`;
      }
    });
  }
  if (items.length === 0) {
    return    null;
  }
}
`;

const formattedJsxText = `export function Component({ items }: { items: Item[] }) {
  if (items.length > 0) {
    items.forEach((item) => {
      if (item.visible)
      {
        const element = (
          <div
            className="flex items-center justify-between rounded-lg border
              border-gray-200 bg-white p-4 shadow-sm"
          >
            <span className="text-sm font-medium">{item.label}</span>
          </div>
        );
        const message = \`line1
  line2
line3\`;
      }
    });
  }
  if (items.length === 0) {
    return    null;
  }
}
`;

const tailwindcssInput = `function Component() {
  if (visible) {
    const element = <div className="p-4 flex shadow-sm bg-white"><span className="font-medium text-sm">x</span></div>;
  }
  const other = <div className="p-4 flex"></div>;
}
`;

const fixtures: Fixture[] = [
  {
    name: 'range formatting with other plugins (1) - prettier-plugin-classnames',
    input: jsxInput,
    output: `export function Component({ items }: { items: Item[] }) {
  if (items.length > 0) {
    items.forEach((item) => {
      if (item.visible) {
        const element = (
          <div
            className="flex items-center justify-between rounded-lg border
              border-gray-200 bg-white p-4 shadow-sm"
          >
            <span className="text-sm font-medium">{item.label}</span>
          </div>
        );
        const message = \`line1
  line2
line3\`;
      }
    });
  }
  if (items.length === 0) {
    return    null;
  }
}
`,
    options: {
      plugins: ['@prettier/plugin-oxc', 'prettier-plugin-classnames', thisPlugin],
      ...classnamesPluginOptions,
      ...getRange(jsxInput, 'const element', 'line3`;'),
    },
  },
  {
    name: 'range formatting with other plugins (2) - prettier-plugin-brace-style',
    input: jsxInput,
    output: `export function Component({ items }: { items: Item[] }) {
  if (items.length > 0) {
    items.forEach((item) => {
      if (item.visible)
      {
        const element = (
          <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
            <span className="text-sm font-medium">{item.label}</span>
          </div>
        );
        const message = \`line1
  line2
line3\`;
      }
    });
  }
  if (items.length === 0) {
    return    null;
  }
}
`,
    options: {
      plugins: ['@prettier/plugin-oxc', 'prettier-plugin-brace-style', thisPlugin],
      ...braceStylePluginOptions,
      ...getRange(jsxInput, 'if (item.visible)', 'line3`;'),
    },
  },
  {
    name: 'range formatting with other plugins (3) - prettier-plugin-tailwindcss',
    input: tailwindcssInput,
    output: `function Component() {
  if (visible) {
    const element = (
      <div className="flex bg-white p-4 shadow-sm">
        <span className="text-sm font-medium">x</span>
      </div>
    );
  }
  const other = <div className="p-4 flex"></div>;
}
`,
    options: {
      plugins: ['@prettier/plugin-oxc', 'prettier-plugin-tailwindcss', thisPlugin],
      ...getRange(tailwindcssInput, 'const element', '</div>;'),
    },
  },
  {
    name: 'range formatting with other plugins (4) - prettier-plugin-classnames and prettier-plugin-brace-style',
    input: jsxInput,
    output: formattedJsxText,
    options: {
      plugins: [
        '@prettier/plugin-oxc',
        'prettier-plugin-classnames',
        'prettier-plugin-brace-style',
        thisPlugin,
      ],
      ...classnamesPluginOptions,
      ...braceStylePluginOptions,
      ...getRange(jsxInput, 'if (item.visible)', 'line3`;'),
    },
  },
  {
    name: 'range formatting with other plugins (5) - formatting the formatted range again changes nothing',
    input: formattedJsxText,
    output: formattedJsxText,
    options: {
      plugins: [
        '@prettier/plugin-oxc',
        'prettier-plugin-classnames',
        'prettier-plugin-brace-style',
        thisPlugin,
      ],
      ...classnamesPluginOptions,
      ...braceStylePluginOptions,
      ...getRange(formattedJsxText, 'if (item.visible)', 'line3`;'),
    },
  },
];

testEach(fixtures, options);
