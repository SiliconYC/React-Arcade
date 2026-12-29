import { createRoot } from 'react-dom/client';
import { App } from './App';
import { Compare } from './Compare';
import { loadArt } from './art';
import { sprites } from './view/sprites';
import './style.css';

const root = createRoot(document.getElementById('root')!);
loadArt().then(art => {
  const query = new URLSearchParams(location.search);
  const Screen = query.has('compare') || (!query.has('campaign') && import.meta.env.MODE === 'trial')
    ? Compare : App;
  root.render(<Screen sprites={sprites(art)} />);
}).catch(() => {
  root.render(<main className="isle failed"><button className="fabric coral" onClick={() => location.reload()}>重新载入绒绒岛</button></main>);
});
