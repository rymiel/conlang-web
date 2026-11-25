import { Button, Classes, Code, HTMLTable, PopoverNext as Popover } from "@blueprintjs/core";
import { Fragment } from "react";

import { type KeywordHelp } from "../site/search";

function SearchHelpContent({ keywords }: { keywords: readonly KeywordHelp[] }) {
  return <div className="search-help">
    <HTMLTable compact>
      <tbody>
        <tr>
          <td>
            <Code>water</Code>
          </td>
          <td>Plain query, each word matched individually</td>
        </tr>
        <tr>
          <td>
            <Code>"to be"</Code>
          </td>
          <td>A phrase.</td>
        </tr>
        <tr>
          <td>
            <Code>/ta/</Code> <Code>[ta]</Code>
          </td>
          <td>The phonemic or phonetic transcription.</td>
        </tr>
        <tr>
          <td>
            <Code>!a</Code>
          </td>
          <td>
            Exact characters: <Code>a</Code> also finds á, but <Code>!a</Code> doesn't.
          </td>
        </tr>
        <tr>
          <td>
            <Code>-is:obsolete</Code>
          </td>
          <td>
            Inverts search, except with plain queries.
          </td>
        </tr>
      </tbody>
    </HTMLTable>
    <HTMLTable compact>
      <thead>
        <tr>
          <th>Keyword</th>
          <th>Searches</th>
        </tr>
      </thead>
      <tbody>
        {keywords.map(({ names, description, values }) => <tr key={names[0]}>
          <td>
            {names.map((name, i) => <Fragment key={name}>
              {i > 0 && " "}
              <Code>{name}:</Code>
            </Fragment>)}
          </td>
          <td>
            {description}
            {values !== undefined && <span className={Classes.TEXT_MUTED}> {values.join(", ")}</span>}
          </td>
        </tr>)}
      </tbody>
    </HTMLTable>
  </div>;
}

export function SearchHelp({ keywords }: { keywords: readonly KeywordHelp[] }) {
  return <Popover
    interactionKind="click"
    placement="bottom-end"
    popoverClassName={Classes.POPOVER_CONTENT_SIZING}
    content={<SearchHelpContent keywords={keywords} />}
  >
    <Button className="dictionary-help" variant="minimal" icon="help" aria-label="Search syntax" />
  </Popover>;
}
