function revealAnswer() {
  const answer = document.getElementById(location.hash.slice(1));
  if (answer?.matches('.faq details')) {
    answer.open = true;
    answer.scrollIntoView({ block: 'start' });
  }
}
window.addEventListener('hashchange', revealAnswer);
revealAnswer();
