import { atom } from 'jotai';
import type { SinkLink } from '@src/types/sink';

export const optionLoginModalAtom = atom(false);

export type ILink = SinkLink;

export const linksAtom = atom<ILink[] | undefined>(undefined);
