import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@haklex/rich-editor-ui';
import { Copy, CopyPlus, FolderInput, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { usePinnedOpen } from '../../../components/preview/pinned-open';
import { highlighted } from '../../../components/preview/pseudo-attrs';
import { Force } from '../../../components/preview/States';
import { triggerClass } from './trigger-class';

export function DropdownPreview() {
  const pinned = usePinnedOpen();
  const [outline, setOutline] = useState(true);
  const [layout, setLayout] = useState('article');
  return (
    <div className="demo-top">
      <DropdownMenu modal={false} {...pinned}>
        <DropdownMenuTrigger className={triggerClass}>Options</DropdownMenuTrigger>
        <DropdownMenuContent className="demo-menu">
          <DropdownMenuItem shortcut="Mod+Shift+C">
            <Copy />
            Copy link
          </DropdownMenuItem>
          <DropdownMenuItem shortcut="Mod+D">
            <CopyPlus />
            Duplicate
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <FolderInput />
            Move to…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>View</DropdownMenuLabel>
            <DropdownMenuCheckboxItem checked={outline} onCheckedChange={setOutline}>
              Show outline
            </DropdownMenuCheckboxItem>
          </DropdownMenuGroup>
          <DropdownMenuRadioGroup value={layout} onValueChange={setLayout}>
            <DropdownMenuRadioItem value="article">Article</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="note">Note</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem shortcut="Mod+Backspace" variant="destructive">
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function DropdownStates() {
  const pinned = usePinnedOpen();
  return (
    <div className="demo-top">
      <DropdownMenu modal={false} {...pinned}>
        <DropdownMenuTrigger className={triggerClass}>States</DropdownMenuTrigger>
        <DropdownMenuContent className="demo-menu">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Group label</DropdownMenuLabel>
            <DropdownMenuItem>Idle</DropdownMenuItem>
            <Force attrs={highlighted}>
              <DropdownMenuItem>Highlighted</DropdownMenuItem>
            </Force>
            <DropdownMenuCheckboxItem checked>Checked</DropdownMenuCheckboxItem>
            <DropdownMenuItem disabled>Disabled</DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value="on">
            <DropdownMenuRadioItem value="on">Radio selected</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="off">Radio idle</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const languages = {
  typescript: 'TypeScript',
  javascript: 'JavaScript',
  rust: 'Rust',
  go: 'Go',
  python: 'Python',
};

export function SelectPreview() {
  const pinned = usePinnedOpen();
  const [value, setValue] = useState('typescript');
  return (
    <div className="demo-top">
      <Select
        items={languages}
        modal={false}
        value={value}
        onValueChange={(v) => setValue(v as string)}
        {...pinned}
      >
        <SelectTrigger className="demo-field">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            <SelectGroupLabel>Web</SelectGroupLabel>
            <SelectItem value="typescript">TypeScript</SelectItem>
            <SelectItem value="javascript">JavaScript</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectGroupLabel>Systems</SelectGroupLabel>
            <SelectItem value="rust">Rust</SelectItem>
            <SelectItem value="go">Go</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
    </div>
  );
}

export function SelectStates() {
  const pinned = usePinnedOpen();
  return (
    <div className="demo-top">
      <Select items={languages} modal={false} value="rust" {...pinned}>
        <SelectTrigger className="demo-field">
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectItem value="typescript">Idle</SelectItem>
          <Force attrs={highlighted}>
            <SelectItem value="javascript">Highlighted</SelectItem>
          </Force>
          <SelectItem value="rust">Selected</SelectItem>
          <SelectItem disabled value="go">
            Disabled
          </SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
