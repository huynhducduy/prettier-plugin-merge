import { thisPlugin, classnamesPluginOptions, getRange, testEach } from '../adaptor';
import type { Fixture } from '../settings';
import { baseOptions } from '../settings';

const options = {
  ...baseOptions,
  parser: 'markdown',
};

const input = `# Title

\`\`\`jsx
export function Foo({ children }) {
  return <div   className="lorem ipsum">{children}</div>;
}
\`\`\`

Some   text.
`;
const range = getRange(input, 'export', '</div>;');

const fixtures: Fixture[] = [
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (1) - zero plugin',
    input,
    output: input,
    options: {
      plugins: [thisPlugin],
      ...range,
    },
  },
  {
    name: 'range formatting does nothing because Prettier does not support it for this parser (2) - prettier-plugin-classnames',
    input,
    output: input,
    options: {
      plugins: ['prettier-plugin-classnames', thisPlugin],
      ...classnamesPluginOptions,
      ...range,
    },
  },
];

testEach(fixtures, options);
