import './style.css';

function App() {
  return (
    <main className="page-shell">
      <nav className="topbar"><span className="mark">SS</span><span>SECRET SANTA, SORTED</span><span className="season">WINTER EXCHANGE · 2026</span></nav>
      <section className="hero">
        <p className="eyebrow">A little more thoughtful. A little less fragile.</p>
        <h1>Good things<br/><em>find their way.</em></h1>
        <p className="intro">A gift exchange designed to keep its promises, even when plans change.</p>
        <div className="hero-actions"><button>Create an exchange <span>↗</span></button><a href="#how">How it works</a></div>
        <div className="postmark" aria-hidden="true"><span>THE<br/>NORTH<br/>POST</span><b>✳</b><small>EST. WITH CARE</small></div>
      </section>
      <section className="paper-note" id="how"><span className="stamp">✳</span><div><p className="eyebrow">A better kind of draw</p><h2>Plans change.<br/><em>Your exchange can adapt.</em></h2><p>We look for a valid draw that is easier to repair later. If someone has to leave, we find the shortest safe reassignment without disturbing gifts that are already locked.</p></div></section>
      <footer><span>MADE FOR THE PEOPLE ON YOUR LIST.</span><span>SECRET SANTA, SORTED · 2026</span></footer>
    </main>
  );
}

export default App;
