import type { Parser, ParserOptions, Plugin, Printer } from 'prettier';
import { format } from 'prettier';
import { parsers as babelParsers } from 'prettier/plugins/babel';
import { printers as estreePrinters } from 'prettier/plugins/estree';
import { parsers as htmlParsers, printers as htmlPrinters } from 'prettier/plugins/html';
import { parsers as postcssParsers, printers as postcssPrinters } from 'prettier/plugins/postcss';
import { parsers as typescriptParsers } from 'prettier/plugins/typescript';

import type { SubstitutePatch } from './core-parts';
import { makePatches, applyPatches, getLineKinds, alignLines } from './core-parts';

const EOL = '\n';

const builtinPrinters: { [astFormat: string]: Printer | undefined } = {
  ...estreePrinters,
  ...htmlPrinters,
  ...postcssPrinters,
};

const RANGE_PROBE_AST_FORMAT = 'merging-range-probe';

/**
 * Passes the result of range formatting from the `parse` call for the whole text to the `parse` call for the range text. Prettier passes a copy of the same options object to both calls.
 */
const RANGE_FORMATTING_CONTEXT = Symbol('prettier-plugin-merge:range-formatting-context');

type RangeFormattingContext = {
  rangeText: string;
  formattedRangeText: string;
};

type RangeFormattingOptions = ParserOptions & {
  [RANGE_FORMATTING_CONTEXT]?: RangeFormattingContext;
};

type RangeFormattingResult = RangeFormattingContext & {
  rangeStart: number;
  rangeEnd: number;
};

/**
 * @deprecated This function is deprecated and will be removed in version 0.12.0. There are still no plans to support the `markdown` and `mdx` parsers. I just thought it would be better to guide users to override Prettier's configuration rather than branching inside this plugin.
 */
async function formatAsCodeblock(text: string, options: ParserOptions, plugins?: Plugin[]) {
  let codeblockStart = '```';
  const codeblockEnd = '```';

  if (options.parser === 'babel') {
    codeblockStart = '```jsx';
  } else if (options.parser === 'typescript') {
    codeblockStart = '```tsx';
  }

  const formattedCodeblock = await format(`${codeblockStart}${EOL}${text}${EOL}${codeblockEnd}`, {
    ...options,
    plugins: plugins ?? [],
    rangeStart: 0,
    rangeEnd: Infinity,
    endOfLine: 'lf',
    parser: options.parentParser,
    parentParser: undefined,
  });
  const formattedText = formattedCodeblock
    .trim()
    .slice(`${codeblockStart}${EOL}`.length, -`${EOL}${codeblockEnd}`.length);

  return formattedText;
}

async function sequentialFormattingAndTryMerging(
  options: ParserOptions,
  plugins: Plugin[],
  externalPlugin?: Plugin,
): Promise<string> {
  const externalPlugins = externalPlugin ? [externalPlugin] : [];

  const { originalText } = options;
  const sequentialFormattingOptions = {
    ...options,
    rangeStart: 0,
    rangeEnd: Infinity,
    endOfLine: 'lf' as const,
    plugins: externalPlugins,
  };

  const firstFormattedTextPromise =
    options.parentParser === 'markdown' || options.parentParser === 'mdx'
      ? formatAsCodeblock(originalText, options)
      : format(originalText, sequentialFormattingOptions);

  /**
   * List of output differences according to the presence or absence of each plugin.
   */
  const patchesPerPlugin: SubstitutePatch[][] = [];

  const sequentiallyMergedText = await plugins.reduce<Promise<string>>(
    async (formattedPrevTextPromise, plugin) => {
      const formattedPrevText = await formattedPrevTextPromise;

      const temporaryFormattedText =
        options.parentParser === 'markdown' || options.parentParser === 'mdx'
          ? await formatAsCodeblock(formattedPrevText, sequentialFormattingOptions, [
              ...externalPlugins,
              plugin,
            ])
          : await format(formattedPrevText, {
              ...sequentialFormattingOptions,
              plugins: [...externalPlugins, plugin],
            });

      const temporaryFormattedTextWithoutPlugin =
        options.parentParser === 'markdown' || options.parentParser === 'mdx'
          ? await formatAsCodeblock(temporaryFormattedText, sequentialFormattingOptions)
          : await format(temporaryFormattedText, sequentialFormattingOptions);

      patchesPerPlugin.push(
        makePatches(temporaryFormattedTextWithoutPlugin, temporaryFormattedText),
      );

      return applyPatches(temporaryFormattedTextWithoutPlugin, patchesPerPlugin);
    },
    firstFormattedTextPromise,
  );

  return sequentiallyMergedText;
}

/**
 * Same as Prettier's `getAlignmentSize`.
 */
function getAlignmentSize(text: string, tabWidth: number): number {
  let size = 0;

  for (const character of text) {
    size = character === '\t' ? size + tabWidth - (size % tabWidth) : size + 1;
  }

  return size;
}

/**
 * Finds the range that Prettier formats when formatting `text` with `options.rangeStart` and `options.rangeEnd` without other plugins.
 *
 * Prettier expands the given range to whole statements using the AST, the printer and the parser name. To get exactly the same range, this runs Prettier's range formatting with a probe plugin that parses with `baseParser`, finds nodes with the hooks of `basePrinter`, and prints the range as a placeholder.
 */
async function findFormattingRange(
  text: string,
  options: ParserOptions,
  parserName: SupportedParserNames,
  baseParser: Parser,
  externalPlugins: Plugin[],
): Promise<[number, number] | null> {
  const basePrinter: (Printer & { features?: unknown }) | undefined =
    externalPlugins.at(0)?.printers?.[baseParser.astFormat] ??
    builtinPrinters[baseParser.astFormat];

  if (!basePrinter) {
    return null;
  }

  let placeholder = '__PRETTIER_PLUGIN_MERGE_RANGE__';

  while (text.includes(placeholder)) {
    placeholder = `_${placeholder}_`;
  }

  let parseCount = 0;
  let hasParsed = false;
  const probePrinter: Printer & { features?: unknown } = {
    features: basePrinter.features,
    getVisitorKeys: basePrinter.getVisitorKeys,
    canAttachComment: basePrinter.canAttachComment,
    getCommentChildNodes: basePrinter.getCommentChildNodes,
    print: () => placeholder,
  };
  const probePlugin: Plugin = {
    parsers: {
      [parserName]: {
        ...baseParser,
        astFormat: RANGE_PROBE_AST_FORMAT,
        // The first call parses the whole text to find the range, and the second one parses the range text to print it.
        parse: async (probeText, probeOptions) => {
          parseCount += 1;

          if (parseCount > 1) {
            return { type: 'RangePlaceholder' };
          }

          const ast = await baseParser.parse(probeText, probeOptions);

          hasParsed = true;

          return ast;
        },
      },
    },
    printers: {
      [RANGE_PROBE_AST_FORMAT]: probePrinter,
    },
  };

  let probedText: string;

  try {
    probedText = await format(text, {
      ...options,
      endOfLine: 'lf',
      plugins: [...externalPlugins, probePlugin],
    });
  } catch (error) {
    /**
     * Syntax errors are thrown as usual. Other errors are thrown while finding the range, e.g. the printer of `prettier-plugin-astro` doesn't support it. Then, nothing is formatted.
     */
    if (!hasParsed) {
      throw error;
    }

    return null;
  }

  const rangeStart = probedText.indexOf(placeholder);

  if (rangeStart === -1) {
    return null;
  }

  const rangeEnd = text.length - (probedText.length - rangeStart - placeholder.length);

  if (
    rangeEnd <= rangeStart ||
    !probedText.startsWith(text.slice(0, rangeStart)) ||
    !probedText.endsWith(text.slice(rangeEnd))
  ) {
    return null;
  }

  return [rangeStart, rangeEnd];
}

const JAVASCRIPT_PARSER_NAMES: SupportedParserNames[] = [
  'babel',
  'babel-ts',
  'typescript',
  'oxc',
  'oxc-ts',
];

type RangeTextFormattingParameters = {
  rangeText: string;
  /**
   * Prettier's output for the range text, without other plugins.
   */
  alignedRangeText: string;
  alignmentSize: number;
  options: ParserOptions;
  plugins: Plugin[];
  externalPlugin?: Plugin;
};

/**
 * Formats the range text nested in blocks, so that it is at the same indentation as in the whole text. Plugins see the real indentation and `printWidth`.
 *
 * Returns `null` if it can't be used: the parser is not a JavaScript parser, the alignment is not a multiple of `tabWidth`, the range text can't be in a block (e.g. `export` in a TypeScript namespace), or the result differs from Prettier's (e.g. a directive is not a directive in a block).
 */
async function formatRangeTextInBlocks(
  parserName: SupportedParserNames,
  {
    rangeText,
    alignedRangeText,
    alignmentSize,
    options,
    plugins,
    externalPlugin,
  }: RangeTextFormattingParameters,
): Promise<string | null> {
  if (!JAVASCRIPT_PARSER_NAMES.includes(parserName) || alignmentSize % options.tabWidth !== 0) {
    return null;
  }

  const depth = alignmentSize / options.tabWidth;
  const indentUnit = options.useTabs ? '\t' : ' '.repeat(options.tabWidth);
  const openingLines = Array.from({ length: depth }, (_, level) => `${indentUnit.repeat(level)}{`);
  const closingLines = Array.from(
    { length: depth },
    (_, level) => `${indentUnit.repeat(level)}}`,
  ).reverse();
  const unwrap = (formattedText: string): string | null => {
    const lines = formattedText.trimEnd().split(EOL);
    const innerLines = lines.slice(depth, lines.length - depth);

    if (
      innerLines.length === 0 ||
      lines.slice(0, depth).join(EOL) !== openingLines.join(EOL) ||
      lines.slice(lines.length - depth).join(EOL) !== closingLines.join(EOL) ||
      !innerLines[0].startsWith(indentUnit.repeat(depth))
    ) {
      return null;
    }

    innerLines[0] = innerLines[0].slice(indentUnit.repeat(depth).length);

    return innerLines.join(EOL);
  };

  const wrappedOptions: ParserOptions = {
    ...options,
    originalText: [...openingLines, rangeText, ...closingLines].join(EOL),
    insertPragma: false,
    requirePragma: false,
  };
  const externalPlugins = externalPlugin ? [externalPlugin] : [];

  try {
    const formattedText = await format(wrappedOptions.originalText, {
      ...wrappedOptions,
      rangeStart: 0,
      rangeEnd: Infinity,
      endOfLine: 'lf',
      plugins: externalPlugins,
    });

    if (unwrap(formattedText) !== alignedRangeText) {
      return null;
    }
  } catch {
    return null;
  }

  return unwrap(await sequentialFormattingAndTryMerging(wrappedOptions, plugins, externalPlugin));
}

/**
 * Formats the range text alone, with `printWidth` reduced by the alignment, then aligns the result like Prettier does. Plugins see the range text at the start of lines, so options other than `printWidth` that limit the width (e.g. `endingPosition: 'relative'` of `prettier-plugin-classnames`) may give a different result than formatting the whole text.
 *
 * Returns `null` if the result without plugins differs from Prettier's (e.g. mixed tabs and spaces in the alignment).
 */
async function formatRangeTextWithReducedWidth({
  rangeText,
  alignedRangeText,
  alignmentSize,
  options,
  plugins,
  externalPlugin,
}: RangeTextFormattingParameters): Promise<string | null> {
  const indentation = options.useTabs
    ? `${'\t'.repeat(Math.floor(alignmentSize / options.tabWidth))}${' '.repeat(
        alignmentSize % options.tabWidth,
      )}`
    : ' '.repeat(alignmentSize);
  const rangeOptions: ParserOptions = {
    ...options,
    originalText: rangeText,
    printWidth: Math.max(options.printWidth - alignmentSize, 0),
    insertPragma: false,
    requirePragma: false,
  };

  const unalignedRangeText = (
    await format(rangeText, {
      ...rangeOptions,
      rangeStart: 0,
      rangeEnd: Infinity,
      endOfLine: 'lf',
      plugins: externalPlugin ? [externalPlugin] : [],
    })
  ).trimEnd();
  const lineKinds = getLineKinds(unalignedRangeText, alignedRangeText, indentation);

  if (!lineKinds) {
    return null;
  }

  const mergedRangeText = (
    await sequentialFormattingAndTryMerging(rangeOptions, plugins, externalPlugin)
  ).trimEnd();

  return alignLines(mergedRangeText, unalignedRangeText, lineKinds, indentation);
}

/**
 * Formats the range like Prettier does, then applies the changes of each plugin to it.
 *
 * Prettier formats the range text alone, at the alignment (indentation) of its first line. Plugins that format at the text level (in `parse`, like this plugin) can't do that, so the range text is formatted with each plugin in a way that gives the same result as Prettier without plugins. If there is no such way, plugins are not applied.
 *
 * Returns `null` if Prettier doesn't format anything (e.g. the parser doesn't support range formatting).
 */
async function formatRangeAndTryMerging(
  text: string,
  options: ParserOptions,
  parserName: SupportedParserNames,
  baseParser: Parser,
  plugins: Plugin[],
  externalPlugin?: Plugin,
): Promise<RangeFormattingResult | null> {
  const externalPlugins = externalPlugin ? [externalPlugin] : [];

  const range = await findFormattingRange(text, options, parserName, baseParser, externalPlugins);

  if (!range) {
    return null;
  }

  const [rangeStart, rangeEnd] = range;
  const rangeText = text.slice(rangeStart, rangeEnd);
  const textBeforeRange = text.slice(0, rangeStart);
  const textAfterRange = text.slice(rangeEnd);

  const formattedText = await format(text, {
    ...options,
    endOfLine: 'lf',
    plugins: externalPlugins,
  });

  if (!formattedText.startsWith(textBeforeRange) || !formattedText.endsWith(textAfterRange)) {
    return null;
  }

  const alignedRangeText = formattedText.slice(
    rangeStart,
    formattedText.length - textAfterRange.length,
  );

  if (plugins.length === 0) {
    return { rangeStart, rangeEnd, rangeText, formattedRangeText: alignedRangeText };
  }

  const lineStart = Math.min(rangeStart, text.lastIndexOf(EOL, rangeStart) + 1);
  const parameters: RangeTextFormattingParameters = {
    rangeText,
    alignedRangeText,
    alignmentSize: getAlignmentSize(
      text.slice(lineStart, rangeStart).match(/^\s*/)?.[0] ?? '',
      options.tabWidth,
    ),
    options,
    plugins,
    externalPlugin,
  };
  const formattedRangeText =
    (await formatRangeTextInBlocks(parserName, parameters)) ??
    (await formatRangeTextWithReducedWidth(parameters)) ??
    alignedRangeText;

  return { rangeStart, rangeEnd, rangeText, formattedRangeText };
}

function transformParser(
  parserName: SupportedParserNames,
  transformOptions:
    | {
        defaultParser: Parser;
        externalPluginName?: string;
      }
    | {
        defaultParser: null;
        externalPluginName: string;
      },
): Parser {
  const { defaultParser, externalPluginName } = transformOptions;

  return {
    ...(defaultParser ?? {}),
    /**
     * The returned AST is not the one of `defaultParser`, so its `locStart` and `locEnd` can't be used. Prettier calls them on the returned AST when range formatting, e.g. to find the range.
     */
    locStart: (node: FormattedTextAST | FormattingRangeAST) => node.start ?? 0,
    locEnd: (node: FormattedTextAST | FormattingRangeAST) => node.end ?? 0,
    parse: async (
      text: string,
      options: RangeFormattingOptions,
    ): Promise<FormattedTextAST | FormattingRangeAST> => {
      const rangeFormattingContext = options[RANGE_FORMATTING_CONTEXT];

      /**
       * Prettier parses the range text after finding the range. It is already formatted.
       */
      if (rangeFormattingContext?.rangeText === text) {
        return {
          type: 'FormattedText',
          body: rangeFormattingContext.formattedRangeText,
          start: 0,
          end: text.length,
        };
      }

      const plugins = options.plugins.filter((plugin) => typeof plugin !== 'string') as Plugin[];
      const pluginIndex = plugins.findIndex(
        (plugin) =>
          Object.values(plugin.parsers ?? {}).every(
            (parser) => parser.astFormat === 'merging-ast',
          ) &&
          Object.entries(plugin.printers ?? {}).every(
            ([astFormat, printer]) =>
              astFormat === 'merging-ast' && Object.keys(printer).every((key) => key === 'print'),
          ),
      );

      if (pluginIndex === -1) {
        throw new Error(
          "The structure of this plugin may have changed. If it's not in development, you may need to report an issue.",
        );
      }

      let externalPlugin: Plugin | undefined;

      if (externalPluginName) {
        externalPlugin = plugins
          .filter((plugin) =>
            // @ts-expect-error: `name` is presumed to be injected internally by Prettier.
            plugin.name?.includes(externalPluginName),
          )
          .at(0);

        if (!externalPlugin) {
          throw new Error(`There is no plugin with the name '${externalPluginName}'.`);
        }
      }

      const parserImplementedPlugins = plugins
        .slice(0, pluginIndex)
        .filter((plugin) => plugin.parsers?.[parserName]);

      const isRangeFormatting =
        !options.parentParser && (options.rangeStart > 0 || options.rangeEnd < text.length);

      if (isRangeFormatting) {
        const baseParser = defaultParser ?? externalPlugin?.parsers?.[parserName];
        const rangeFormattingResult = baseParser
          ? await formatRangeAndTryMerging(
              text,
              options,
              parserName,
              baseParser,
              parserImplementedPlugins,
              externalPlugin,
            )
          : null;

        /**
         * A node without location. Prettier finds no range and returns the text unchanged.
         */
        if (!rangeFormattingResult) {
          return {
            type: 'FormattedText',
            body: text,
          };
        }

        const { rangeStart, rangeEnd, rangeText, formattedRangeText } = rangeFormattingResult;

        options[RANGE_FORMATTING_CONTEXT] = { rangeText, formattedRangeText };

        /**
         * Prettier finds the range from the nodes that are source elements, which depends on the parser: for JavaScript parsers, a node whose type ends with `Statement`, and for `vue`, a node that is not the root.
         */
        return {
          type: 'FormattingRangeStatement',
          start: rangeStart,
          end: rangeEnd,
        };
      }

      const result = await sequentialFormattingAndTryMerging(
        {
          ...options,
          originalText: text,
        },
        parserImplementedPlugins,
        externalPlugin,
      );

      return {
        type: 'FormattedText',
        body: result,
      };
    },
    astFormat: 'merging-ast',
  };
}

export const parsers: { [parserName: string]: Parser } = {
  babel: transformParser('babel', {
    defaultParser: babelParsers.babel,
  }),
  'babel-ts': transformParser('babel-ts', {
    defaultParser: babelParsers['babel-ts'],
  }),
  typescript: transformParser('typescript', {
    defaultParser: typescriptParsers.typescript,
  }),
  angular: transformParser('angular', {
    defaultParser: htmlParsers.angular,
  }),
  html: transformParser('html', {
    defaultParser: htmlParsers.html,
  }),
  vue: transformParser('vue', {
    defaultParser: htmlParsers.vue,
  }),
  css: transformParser('css', {
    defaultParser: postcssParsers.css,
  }),
  scss: transformParser('scss', {
    defaultParser: postcssParsers.scss,
  }),
  less: transformParser('less', {
    defaultParser: postcssParsers.less,
  }),
  oxc: transformParser('oxc', {
    defaultParser: null,
    externalPluginName: '@prettier/plugin-oxc',
  }),
  'oxc-ts': transformParser('oxc-ts', {
    defaultParser: null,
    externalPluginName: '@prettier/plugin-oxc',
  }),
  astro: transformParser('astro', {
    defaultParser: null,
    externalPluginName: 'prettier-plugin-astro',
  }),
  svelte: transformParser('svelte', {
    defaultParser: null,
    externalPluginName: 'prettier-plugin-svelte',
  }),
};
