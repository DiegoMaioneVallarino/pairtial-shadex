/** Script-tag build: window.Shadex = { ShadexPage, PRESETS, validateScene } */
import { ShadexPage } from './page';
import { PRESETS } from '../core/presets';
import { validateScene } from '../core/export';

(window as unknown as { Shadex: unknown }).Shadex = { ShadexPage, PRESETS, validateScene };
