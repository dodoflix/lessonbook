import { useRef } from 'react';

import { Button, type ButtonProps } from './Button';

/** A button that opens the file picker (the native input stays hidden). `onFile` gets the chosen file; choosing the same file again fires again. */
export function FileButton({ accept, onFile, ...button }: Omit<ButtonProps, 'onClick' | 'type'> & { accept?: string; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...button} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}
