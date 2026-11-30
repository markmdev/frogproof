import { drawView } from './check-view.ts';
import { drawResults, type ResultsData } from './results.ts';
import { savedView, type CheckData } from './saved-view.ts';

const name = document.body.dataset.check;
const root = document.getElementById('check');
const results = document.getElementById('results');

if (name && root) {
  fetch(`/checks/${name}.json`)
    .then((response) => response.json())
    .then((data: CheckData) => drawView(root, savedView(data)));
}

if (results) {
  fetch('/results.json')
    .then((response) => response.json())
    .then((data: ResultsData) => drawResults(results, data));
}
