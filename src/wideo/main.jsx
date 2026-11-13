import { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import '../styles/tokens.css';

function Wideo() {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    fetch('/local/video/health')
      .then((res) => res.json())
      .then(setHealth, () => setHealth({ error: true }));
  }, []);

  const notes = [];
  if (health?.error) notes.push('Pomocnik nie odpowiada.');
  else if (health) {
    if (!health.sam) {
      notes.push('Tryb dokładny niedostępny. Zainstaluj SAM 3D Body: tools/pose-from-video/body3d-setup.sh, potem uruchom npm run wideo ponownie.');
    }
    if (!health.key) notes.push('Szkice nie będą wgrywane: brak klucza WIDEO_API_TOKEN.');
    if (health.sam && health.key) notes.push('Gotowe.');
  }

  return (
    <main style={{ padding: '32px 16px', maxWidth: 720, margin: '0 auto', fontFamily: 'var(--font-body)', color: 'var(--suit)' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 700 }}>Wideo</h1>
      {notes.map((note) => (
        <p key={note} style={{ marginTop: 12, color: 'var(--muted)' }}>
          {note}
        </p>
      ))}
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Wideo />);
