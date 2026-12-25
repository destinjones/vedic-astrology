import { useEffect, useState } from 'react';
import type { BirthInput } from '../types/chart';
import { rashiArt } from '../data/art';
import { risingAndMoon, type Signs } from '../engine';

/** A person's rising and Moon sign, for a list. Null until worked out, which happens in the background. */
export function useSigns(input: BirthInput | null | undefined): Signs | null {
  const [found, setFound] = useState<{ input: BirthInput; signs: Signs | null }>();
  useEffect(() => {
    if (!input) return;
    let open = true;
    void risingAndMoon(input).then((signs) => { if (open) setFound({ input, signs }); });
    return () => { open = false; };
  }, [input]);
  return found && found.input === input ? found.signs : null;
}

/**
 * The medallion of a person's Moon sign, beside their name in a list. The Moon stays in a sign for
 * more than two days, so it holds even when the birth time is rough.
 */
export function SignMedal({ input, size }: { input: BirthInput | null | undefined; size: number }) {
  const signs = useSigns(input);
  return (
    <span className="sign-medal" style={{ width: size, height: size }} aria-hidden>
      {signs && <img src={rashiArt(signs.moon, true)} alt="" width={size} height={size} decoding="async" />}
    </span>
  );
}
