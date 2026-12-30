// ?career: the living world's career.
import { career } from './app.ts';
import '../../offline/save.ts';
import { browserSaves } from '../../storage/careers.ts';

const page = document.createElement('div');
document.body.style.margin = '0';
document.body.append(page);
career(page, browserSaves());
