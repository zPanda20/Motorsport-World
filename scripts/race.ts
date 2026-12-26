import { prepareContext } from '../src/race/context.ts';
import { headless } from '../src/race/session.ts';

console.log(JSON.stringify(headless(await prepareContext()), null, 2));
