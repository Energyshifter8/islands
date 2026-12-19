import Portfolio from '@/components/Portfolio';
import { profile, projects } from '@/data/portfolio';

export default function Home() {
  return (
    <main>
      <Portfolio />
      {/* Without JavaScript there is no 3D: show the plain project list instead. */}
      <noscript>
        <div className="fixed inset-0 z-50 overflow-y-auto bg-paper px-5 py-8">
          <h1 className="text-3xl font-bold">{profile.name}</h1>
          <p className="mb-6 opacity-80">{profile.tagline}</p>
          <ul className="grid gap-4">
            {projects.map((p) => (
              <li key={p.id}>
                <p className="text-sm opacity-70">{p.island}</p>
                <a className="text-xl font-semibold underline" href={p.link}>{p.title}</a>
                <p>{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </noscript>
    </main>
  );
}
