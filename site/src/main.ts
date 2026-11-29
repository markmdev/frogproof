import { drawView } from './check-view.ts';
import { savedView, type CheckData } from './saved-view.ts';

const name = document.body.dataset.check;
const root = document.getElementById('check');

if (name && root) {
  fetch(`/checks/${name}.json`)
    .then((response) => response.json())
    .then((data: CheckData) => drawView(root, savedView(data)));
}
