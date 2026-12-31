// What runs on the browser's audio thread: Parc Fermé's mixer, with our tuning of the V8.
import '../../content/generated/parc-ferme-gen4/client/src/audio/processor.ts';
import { tuneStockV8 } from './stockV8.ts';

tuneStockV8();
