let allCards = [];
let cardsById = new Map();
let lastExchangeResults = [];
let lastExchangeIsUnfiltered = false;

function cardName(card) {
  if (!card) return '';
  const lang = i18n.getLang();
  if (lang === 'en') return card.english_name || card.name;
  if (lang === 'ja') return card.japanese_name || card.name;
  if (lang === 'ko') return card.korean_name || card.name;
  return card.name;
}

const authArea = {
  loginBtn: document.getElementById('btn-show-login'),
  registerBtn: document.getElementById('btn-show-register'),
  welcomeDropdown: document.getElementById('welcome-dropdown'),
  logoutBtn: document.getElementById('btn-logout'),
  welcomeText: document.getElementById('welcome-text')
};

const alertBox = document.getElementById('alert-box');
const alertMessage = document.getElementById('alert-message');
const alertIcon = document.getElementById('alert-icon');

const exchangeForm = document.getElementById('exchange-form');
const exchangeFilterBody = document.getElementById('exchange-filter-body');
const exchangeWantedSelect = document.getElementById('exchange-wanted');
const exchangeOfferedSelect = document.getElementById('exchange-offered');
const exchangeServerSelect = document.getElementById('exchange-server');
const exchangeResults = document.getElementById('exchange-results');
const exchangeResultTemplate = document.getElementById('exchange-result-template');
const quickMatchBtn = document.getElementById('btn-quick-match');
const quickMatchUidList = document.getElementById('quick-match-uid-list');
const quickMatchModalEl = document.getElementById('quick-match-modal');
let quickMatchModal;
let excludedUids = new Set();

const ALERT_ICON_PATHS = {
  success:
    '<path d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0m-3.97-3.03a.75.75 0 0 0-1.08.022L7.477 9.417 5.384 7.323a.75.75 0 0 0-1.06 1.06L6.97 11.03a.75.75 0 0 0 1.079-.02l3.992-4.99a.75.75 0 0 0-.01-1.05z"/>',
  danger:
    '<path d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5m.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2"/>'
};

function showAlert(message, type = 'danger') {
  alertIcon.innerHTML = ALERT_ICON_PATHS[type] || '';
  alertMessage.textContent = message;
  alertBox.className = `alert alert-dismissible d-flex align-items-center alert-${type}`;
  alertBox.classList.remove('d-none');
}

function hideAlert() {
  alertBox.classList.add('d-none');
}

document.getElementById('btn-alert-close').addEventListener('click', hideAlert);

function refreshAuthUI() {
  const token = getToken();
  const username = localStorage.getItem(USERNAME_KEY);
  const isLoggedIn = Boolean(token);

  authArea.loginBtn.classList.toggle('d-none', isLoggedIn);
  authArea.registerBtn.classList.toggle('d-none', isLoggedIn);
  authArea.welcomeDropdown.classList.toggle('d-none', !isLoggedIn);
  document.getElementById('lang-dropdown-guest').classList.toggle('d-none', isLoggedIn);
  quickMatchBtn.classList.toggle('d-none', !isLoggedIn);
  document.getElementById('exchange-login-hint').classList.toggle('d-none', isLoggedIn);

  if (isLoggedIn) {
    authArea.welcomeText.textContent = username;
    refreshAdminNav();
  }
}

async function loadCardsCatalog() {
  const response = await fetch('data/cards.json');
  allCards = await response.json();
  cardsById = new Map(allCards.map((card) => [card.id, card]));
}

function createCardCheckbox(card, groupId) {
  const wrapper = document.createElement('div');
  wrapper.className = 'card-tile';

  const input = document.createElement('input');
  input.className = 'card-tile-input';
  input.type = 'checkbox';
  input.value = card.id;
  input.id = `${groupId}-${card.id}`;

  const label = document.createElement('label');
  label.className = 'card-tile-label';
  label.setAttribute('for', input.id);

  const img = document.createElement('img');
  img.className = 'card-tile-img';
  img.src = card.image_url;
  img.alt = '';
  img.loading = 'lazy';

  const name = document.createElement('span');
  name.className = 'card-tile-name';
  name.textContent = cardName(card);

  label.appendChild(img);
  label.appendChild(name);
  wrapper.appendChild(input);
  wrapper.appendChild(label);
  return wrapper;
}

function populateExchangeCardOptions() {
  const prevWanted = new Set(Array.from(exchangeWantedSelect.querySelectorAll('input:checked')).map((input) => input.value));
  const prevOffered = new Set(Array.from(exchangeOfferedSelect.querySelectorAll('input:checked')).map((input) => input.value));

  exchangeWantedSelect.innerHTML = '';
  exchangeOfferedSelect.innerHTML = '';

  allCards.forEach((card) => {
    const wantedCheckbox = createCardCheckbox(card, 'exchange-wanted');
    const offeredCheckbox = createCardCheckbox(card, 'exchange-offered');

    if (prevWanted.has(String(card.id))) wantedCheckbox.querySelector('input').checked = true;
    if (prevOffered.has(String(card.id))) offeredCheckbox.querySelector('input').checked = true;

    exchangeWantedSelect.appendChild(wantedCheckbox);
    exchangeOfferedSelect.appendChild(offeredCheckbox);
  });
}

const cardPreviewModalEl = document.getElementById('card-preview-modal');
const cardPreviewImg = document.getElementById('card-preview-img');
const cardPreviewName = document.getElementById('card-preview-name');
let cardPreviewModal;

function showCardPreview(card) {
  cardPreviewImg.src = card.image_url;
  cardPreviewImg.alt = cardName(card);
  cardPreviewName.textContent = cardName(card);
  cardPreviewModal = cardPreviewModal || new bootstrap.Modal(cardPreviewModalEl);
  cardPreviewModal.show();
}

function renderCardThumbs(cardIds, container) {
  cardIds.forEach((cardId) => {
    const card = cardsById.get(cardId);
    if (!card) return;

    const chip = document.createElement('span');
    chip.className = 'exchange-card-chip';
    chip.setAttribute('role', 'button');
    chip.tabIndex = 0;
    chip.title = cardName(card);
    chip.addEventListener('click', () => showCardPreview(card));
    chip.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        showCardPreview(card);
      }
    });

    const img = document.createElement('img');
    img.className = 'exchange-card-thumb';
    img.src = card.image_url;
    img.alt = cardName(card);

    const name = document.createElement('span');
    name.textContent = cardName(card);

    chip.appendChild(img);
    chip.appendChild(name);
    container.appendChild(chip);
  });

  const isEmpty = !container.children.length;
  container.classList.toggle('is-empty', isEmpty);
  if (isEmpty) container.textContent = i18n.t('index.none');
}

function renderExchangeResults(results, isUnfiltered = lastExchangeIsUnfiltered) {
  lastExchangeResults = results;
  lastExchangeIsUnfiltered = isUnfiltered;
  exchangeResults.innerHTML = '';

  if (results.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'text-muted text-center py-3';

    if (isUnfiltered) {
      const [firstLine, ...restLines] = i18n.t('index.noDataYet').split('\n');

      const firstP = document.createElement('p');
      firstP.className = 'mb-2';
      const strong = document.createElement('strong');
      strong.textContent = firstLine;
      firstP.appendChild(strong);
      empty.appendChild(firstP);

      if (restLines.length) {
        const restP = document.createElement('p');
        restP.className = 'mb-0';
        restP.style.whiteSpace = 'pre-line';
        restP.textContent = restLines.join('\n');
        empty.appendChild(restP);
      }
    } else {
      const p = document.createElement('p');
      p.className = 'mb-0';
      p.textContent = i18n.t('index.noResults');
      empty.appendChild(p);
    }

    exchangeResults.appendChild(empty);
    return;
  }

  results.forEach((item) => {
    const fragment = exchangeResultTemplate.content.cloneNode(true);

    i18n.applyI18n(fragment);
    fragment.querySelector('.exchange-result-user').textContent = item.user_name;
    fragment.querySelector('.exchange-result-uid').textContent = i18n.t('index.uidLabel') + item.genshin_uid;
    renderCardThumbs(item.offered_card_ids, fragment.querySelector('.exchange-result-offered'));
    renderCardThumbs(item.wanted_card_ids, fragment.querySelector('.exchange-result-wanted'));

    const hasContact = Boolean(item.contact_info);
    const contactBadge = fragment.querySelector('.exchange-result-contact');
    contactBadge.classList.toggle('has-contact', hasContact);
    contactBadge.classList.toggle('no-contact', !hasContact);
    fragment.querySelector('.exchange-result-contact-text').textContent = hasContact
      ? item.contact_info
      : i18n.t('index.contactHidden');

    const deleteBtn = fragment.querySelector('.exchange-result-admin-delete');
    if (getUserRole() === 'ADMIN') {
      deleteBtn.textContent = i18n.t('admin.deleteUidData');
      deleteBtn.classList.remove('d-none');
      deleteBtn.addEventListener('click', () => handleAdminDeleteUid(item));
    }

    exchangeResults.appendChild(fragment);
  });
}

async function handleAdminDeleteUid(item) {
  const confirmed = window.confirm(
    i18n.t('admin.confirmDeleteUidData', { name: item.user_name, uid: item.genshin_uid })
  );
  if (!confirmed) return;

  try {
    await adminApi.forceDeleteUidCards(item.user_id, item.genshin_uid);
    showAlert(i18n.t('admin.deleteUidDataSuccess', { uid: item.genshin_uid }), 'success');
    searchExchange();
  } catch (error) {
    showAlert(error.message);
  }
}

async function searchExchange() {
  const wanted = Array.from(exchangeWantedSelect.querySelectorAll('input:checked')).map((input) => input.value);
  const offered = Array.from(exchangeOfferedSelect.querySelectorAll('input:checked')).map((input) => input.value);
  const server = exchangeServerSelect.value;

  try {
    const result = await exchangeApi.search({ wanted, offered, server });
    const data = excludedUids.size
      ? result.data.filter((item) => !excludedUids.has(item.genshin_uid))
      : result.data;
    const isUnfiltered = wanted.length === 0 && offered.length === 0 && !server && excludedUids.size === 0;
    renderExchangeResults(data, isUnfiltered);
  } catch (error) {
    showAlert(error.message);
  }
}

exchangeForm.addEventListener('submit', (event) => {
  event.preventDefault();
  hideAlert();
  searchExchange();
  bootstrap.Collapse.getOrCreateInstance(exchangeFilterBody).hide();
});

document.querySelectorAll('.exchange-clear-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.clearTarget)
      .querySelectorAll('input:checked')
      .forEach((input) => { input.checked = false; });
  });
});

function alignClearButtons() {
  document.querySelectorAll('.exchange-clear-btn').forEach((btn) => {
    const picker = document.getElementById(btn.dataset.clearTarget);
    const tiles = Array.from(picker.querySelectorAll('.card-tile'));
    if (tiles.length === 0) return;

    const firstTop = tiles[0].getBoundingClientRect().top;
    const firstRow = tiles.filter((tile) => Math.abs(tile.getBoundingClientRect().top - firstTop) < 2);
    const lastTileRight = firstRow[firstRow.length - 1].getBoundingClientRect().right;
    btn.style.marginRight = `${Math.max(0, picker.getBoundingClientRect().right - lastTileRight)}px`;
  });
}

exchangeFilterBody.addEventListener('shown.bs.collapse', alignClearButtons);
window.addEventListener('resize', alignClearButtons);

function getServerFromUidPrefix(uid) {
  if (/^7/.test(uid)) return 'Europe';
  if (/^6/.test(uid)) return 'America';
  if (/^(8|18)/.test(uid)) return 'Asia';
  if (/^9/.test(uid)) return 'TWHKMO';
  return '';
}

function applyQuickMatch(summary, allMyUids) {
  exchangeWantedSelect.querySelectorAll('input').forEach((input) => {
    input.checked = summary.wanted.includes(Number(input.value));
  });
  exchangeOfferedSelect.querySelectorAll('input').forEach((input) => {
    input.checked = summary.offered.includes(Number(input.value));
  });
  exchangeServerSelect.value = getServerFromUidPrefix(summary.genshin_uid);
  excludedUids = new Set(allMyUids.map((u) => u.genshin_uid));

  showAlert(i18n.t('index.quickMatchApplied', { uid: summary.genshin_uid }), 'success');
  bootstrap.Collapse.getOrCreateInstance(exchangeFilterBody).show();
}

quickMatchBtn.addEventListener('click', async () => {
  hideAlert();
  try {
    const result = await myCardsApi.listUids();
    const uids = result.data;

    if (uids.length === 0) {
      showAlert(i18n.t('index.quickMatchNoUid'));
      return;
    }

    if (uids.length === 1) {
      applyQuickMatch(uids[0], uids);
      return;
    }

    quickMatchUidList.innerHTML = '';
    uids.forEach((summary) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'list-group-item list-group-item-action d-flex align-items-center gap-2 py-3';

      const label = document.createElement('span');
      label.className = 'quick-match-uid-label';
      const arrow = document.createElement('span');
      arrow.className = 'uid-arrow-icon';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '▸';
      const text = document.createElement('span');
      text.textContent = i18n.t('index.uidLabel') + summary.genshin_uid;
      label.append(arrow, text);
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        quickMatchModal.hide();
        applyQuickMatch(summary, uids);
      });
      quickMatchUidList.appendChild(btn);
    });

    quickMatchModal = quickMatchModal || new bootstrap.Modal(quickMatchModalEl);
    quickMatchModal.show();
  } catch (error) {
    showAlert(error.message);
  }
});

authArea.logoutBtn.addEventListener('click', () => {
  clearSession();
  location.reload();
});

document.addEventListener('langchange', () => {
  populateExchangeCardOptions();
  renderExchangeResults(lastExchangeResults);
});

(async function init() {
  await loadCardsCatalog();
  populateExchangeCardOptions();
  searchExchange();
  refreshAuthUI();
})();
