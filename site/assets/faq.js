function revealAnswer() {
  const answer = document.getElementById(location.hash.slice(1));
  if (answer?.matches('.faq details')) {
    answer.open = true;
    answer.scrollIntoView({ block: 'start' });
  }
}
window.addEventListener('hashchange', revealAnswer);
revealAnswer();

const languages = document.querySelector('.languages');
if (languages) {
  document.addEventListener('click', event => {
    if (!languages.contains(event.target)) languages.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && languages.open) {
      languages.open = false;
      languages.querySelector('summary').focus();
    }
  });
  languages.addEventListener('focusout', event => {
    if (!languages.contains(event.relatedTarget)) languages.open = false;
  });
  const updateLinks = () => {
    const anchor = document.getElementById(location.hash.slice(1));
    for (const link of languages.querySelectorAll('a')) {
      link.hash = anchor?.matches('section, .faq details, #demo') ? location.hash : '';
    }
  };
  updateLinks();
  window.addEventListener('hashchange', updateLinks);
}
