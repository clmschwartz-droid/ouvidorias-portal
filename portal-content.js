(function () {
  'use strict';

  const DATA = {
    noticias: 'conteudo/noticias.json',
    documentos: 'conteudo/documentos.json',
    bibliografia: 'conteudo/bibliografia.json',
    multimidia: 'conteudo/multimidia.json',
    manifestacoes: 'conteudo/manifestacoes.json',
    conselhoCurador: 'conteudo/conselho-curador.json',
    configuracao: 'conteudo/configuracao.json'
  };

  const esc = (value = '') => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

  const rawSafeUrl = (value = '') => {
    const url = String(value || '').trim();
    if (!url) return '';
    if (/^https?:\/\//.test(url)) return url;
    if (/^\/(?!\/)/.test(url)) {
      if (window.location.hostname === 'raw.githack.com') {
        const previewParts = window.location.pathname.split('/').filter(Boolean);
        if (previewParts.length >= 3) return `/${previewParts.slice(0, 3).join('/')}${url}`;
      }
      return url;
    }
    if (/^[a-zA-Z0-9_.-]+\//.test(url)) return url;
    return '';
  };

  const safeUrl = (value = '') => esc(rawSafeUrl(value));

  const newTabAttrs = (value) => value === false ? '' : ' target="_blank" rel="noopener"';

  const datePt = (value) => {
    if (!value) return '';
    const d = new Date(`${value}T12:00:00`);
    if (Number.isNaN(d.getTime())) return esc(value);
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: 'long', year: 'numeric'
    }).format(d);
  };

  const brasiliaDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
  });

  function todayInBrasilia() {
    const parts = Object.fromEntries(brasiliaDate.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  }

  async function fetchItems(url) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const data = await res.json();
      return Array.isArray(data.items) ? data.items : [];
    } catch (err) {
      console.warn(`[Portal] Não foi possível carregar ${url}:`, err);
      return [];
    }
  }

  async function fetchJson(url) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const data = await res.json();
      return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    } catch (err) {
      console.warn(`[Portal] Não foi possível carregar ${url}:`, err);
      return {};
    }
  }

  function actionButton({ label, url, icon = 'external-link', newTab = true, download = false }) {
    const href = safeUrl(url);
    if (!href) return '';
    const behavior = download ? ' download' : newTabAttrs(newTab);
    return `<a href="${href}"${behavior} class="inline-flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-lg text-white hover:opacity-90 transition" style="background-color:#4B9DAB;"><i data-lucide="${esc(icon)}" class="w-4 h-4"></i>${esc(label || 'Acessar')}</a>`;
  }

  function relatedLinkButtons(item) {
    if (!Array.isArray(item.links)) return '';
    return item.links.map((link) => {
      if (!link || !link.url) return '';
      return actionButton({
        label: link.label || 'Acessar',
        url: link.url,
        icon: link.icon || 'external-link',
        newTab: true,
        download: false
      });
    }).join('');
  }

  function linkButtons(item) {
    const links = [];
    if (item.arquivo) {
      links.push({
        label: item.arquivo_label || 'Baixar arquivo',
        url: item.arquivo,
        icon: 'file-down',
        download: true
      });
    }
    if (item.link) {
      links.push({
        label: item.link_label || 'Acessar fonte',
        url: item.link,
        icon: 'external-link',
        newTab: item.link_nova_aba !== false
      });
    }
    if (Array.isArray(item.links)) {
      item.links.forEach((l) => {
        if (l && l.url) {
          links.push({
            label: l.label || 'Acessar',
            url: l.url,
            icon: l.icon || (l.download === true ? 'file-down' : 'external-link'),
            newTab: l.nova_aba !== false,
            download: l.download === true
          });
        }
      });
    }
    return links.map(actionButton).join('');
  }

  function renderNoticias(items) {
    const host = document.getElementById('noticias-dinamicas');
    if (!host) return;

    const today = todayInBrasilia();
    const available = items.filter((item) => item && (
      !/^\d{4}-\d{2}-\d{2}$/.test(item.date || '') || item.date <= today
    ));

    available.forEach((item) => {
      if (!item.substitui) return;
      const id = String(item.substitui).replace(/"/g, '\\"');
      document.querySelectorAll(`[data-legacy-id="${id}"]`).forEach((el) => el.classList.add('hidden'));
    });

    const visiveis = available.filter((item) => item.publicado !== false);
    setupNewsPermalinks(visiveis);
    if (!visiveis.length) return;

    // A ordem depende da data editorial, nunca do momento em que a edição foi salva/publicada.
    const byDate = [...visiveis].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const destaque = byDate.find((item) => item.destaque === true) || byDate[0];
    const ordered = destaque ? [destaque, ...byDate.filter((item) => item !== destaque)] : byDate;

    const featuredCard = newsCard(destaque, 'featured');
    const secondaryCards = ordered.slice(1, 3).map((item, index) => newsCard(item, 'secondary', index + 1));
    const archive = ordered.slice(3);
    const archiveCards = archive.map((item, index) => `<h4 class="news-archive-item">
      <button type="button" class="news-open" data-news-index="${index + 3}" aria-haspopup="dialog">
        <span class="news-archive-title">${esc(item.title)}</span>
        ${index < 3 && item.subtitulo ? `<span class="news-archive-subtitle">${esc(item.subtitulo)}</span>` : ''}
      </button>
    </h4>`);
    host.innerHTML = `<div class="news-cover">${featuredCard}${secondaryCards.length ? `<div class="news-card-rail" data-scroll-cues data-scroll-label="notícias em destaque">${secondaryCards.join('')}</div>` : ''}</div>
      ${archiveCards.length ? `<section class="news-archive" aria-labelledby="news-archive-heading">
        <h3 id="news-archive-heading">Mais notícias</h3>
        <div class="news-archive-grid">
          <div class="news-recent-rail" data-scroll-cues data-scroll-label="notícias recentes">${archiveCards.slice(0, 3).join('')}</div>
          ${archiveCards.slice(3).join('')}
        </div>
      </section>` : ''}
      ${secondaryCards.length ? `<dialog class="news-dialog" aria-labelledby="news-dialog-title">
        <div class="news-dialog-toolbar"><form method="dialog"><button type="submit" class="news-dialog-close" autofocus>Fechar</button></form></div>
        <div class="news-dialog-content"></div>
      </dialog>` : ''}`;

    setupNewsReadMore(host);
    setupNewsDialog(host, ordered);
  }

  function newsCard(item, variant, index) {
    const featured = variant === 'featured';
    const secondary = variant === 'secondary';
    const heading = variant === 'standalone' ? 'h2' : 'h3';
    const image = safeUrl(item.imagem);
    const meta = [datePt(item.date), item.local ? esc(item.local) : ''].filter(Boolean).join(' · ');
    const buttons = linkButtons(item);
    const title = esc(item.title);
    const quotes = secondary ? '' : newsQuotes(item.citacoes);
    const readMore = featured && (item.texto || quotes)
      ? `<button type="button" class="news-read-more" aria-expanded="false" aria-controls="${[item.texto && 'news-featured-text', quotes && 'news-featured-quotes'].filter(Boolean).join(' ')}"${quotes ? '' : ' hidden'}>Leia mais</button>`
      : '';
    const share = !secondary && item._slug
      ? `<button type="button" class="news-share" data-news-share="${esc(item._slug)}" data-news-share-path="${esc(item._share_path)}">Copiar link da notícia</button><span class="news-share-status" role="status"></span><div hidden><input type="url" readonly aria-label="Link da notícia" class="w-full mt-2 p-2 border rounded text-sm"></div>`
      : '';
    return `<article class="news-card news-card-${variant} bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      ${featured ? `<div class="p-3 text-white text-xs font-bold uppercase tracking-wider" style="background-color:#4B9DAB;">${esc(item.tipo || 'Notícia')} em destaque</div>` : ''}
      <div class="news-card-body p-6 md:p-8">
        ${image ? `<figure class="news-card-image mb-5 overflow-hidden rounded-lg bg-slate-50"><img src="${image}" alt="${esc(item.imagem_alt || item.title)}" class="w-full h-auto block">${item.imagem_legenda ? `<figcaption class="px-3 py-2 text-[11px] leading-relaxed text-slate-500 border-t border-slate-100">${esc(item.imagem_legenda)}</figcaption>` : ''}</figure>` : ''}
        <div class="news-card-kicker text-[10px] font-bold uppercase tracking-wider mb-2" style="color:#3d7f8c;">${esc(item.tipo || 'Notícia')}</div>
        <${heading}${variant === 'detail' ? ' id="news-dialog-title"' : ''} class="news-card-title text-xl font-bold text-slate-800 mb-1">${secondary ? `<button type="button" class="news-open" data-news-index="${index}" aria-haspopup="dialog">${title}</button>` : title}</${heading}>
        ${item.subtitulo ? `<p class="news-card-subtitle text-sm text-slate-500 mb-4">${esc(item.subtitulo)}</p>` : ''}
        ${meta ? `<p class="text-xs text-slate-500 mb-4">${meta}</p>` : ''}
        ${item.texto && !secondary ? `<p${featured ? ' id="news-featured-text"' : ''} class="news-card-text text-sm text-slate-600 leading-relaxed mb-4 whitespace-pre-line${featured ? ' news-text-collapsed' : ''}">${esc(item.texto)}</p>` : ''}
        ${readMore}
        ${quotes ? `<div${featured ? ' id="news-featured-quotes" hidden' : ''}>${quotes}</div>` : ''}
        ${item.autor ? `<p class="text-xs text-slate-500${item.fonte ? ' mb-1' : ' mb-4'}">Por ${esc(item.autor)}</p>` : ''}
        ${item.fonte ? `<p class="text-xs text-slate-500 mb-4">Fonte: ${esc(item.fonte)}</p>` : ''}
        ${buttons ? `<div class="news-card-actions flex flex-wrap gap-2 pt-2">${buttons}</div>` : ''}
        ${share}
      </div>
    </article>`;
  }

  function newsQuotes(quotes) {
    if (!Array.isArray(quotes?.trechos)) return '';
    const excerpts = quotes.trechos.filter((text) => typeof text === 'string' && text.trim());
    if (!excerpts.length) return '';
    const introduction = quotes.introducao ? `<p class="text-sm text-slate-600 leading-relaxed mb-3">${esc(quotes.introducao)}</p>` : '';
    return introduction + excerpts.map((text) => `<blockquote lang="es" class="border-l-2 border-slate-200 pl-3 mb-3 text-sm text-slate-600 leading-relaxed"><em>${esc(text)}</em></blockquote>`).join('');
  }

  function setupNewsDialog(host, items) {
    const dialog = host.querySelector('.news-dialog');
    if (!dialog) return;
    const content = dialog.querySelector('.news-dialog-content');

    host.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-news-index]');
      if (!trigger || dialog.open) return;
      const item = items[Number(trigger.dataset.newsIndex)];
      if (!item) return;
      content.innerHTML = newsCard(item, 'detail');
      dialog.showModal();
      dialog.scrollTop = 0;
      if (window.lucide) window.lucide.createIcons();
    });
  }

  function setupNewsPermalinks(items) {
    const section = document.getElementById('noticia');
    if (!section) return;
    const content = section.querySelector('.news-permalink-content');

    const openFromHash = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#noticia/')) {
        if (hash === '#noticias' || !section.classList.contains('hidden')) window.navigate('noticias');
        return;
      }
      const item = items.find((entry) => entry._slug === hash.slice('#noticia/'.length));
      content.innerHTML = item
        ? newsCard(item, 'standalone')
        : '<h2 class="text-xl font-bold">Notícia indisponível</h2>';
      window.navigate('noticia');
      if (window.lucide) window.lucide.createIcons();
    };

    window.addEventListener('hashchange', openFromHash);
    document.getElementById('noticias').addEventListener('click', copyNewsLink);
    section.addEventListener('click', copyNewsLink);
    openFromHash();
  }

  async function copyNewsLink(event) {
    const button = event.target.closest('[data-news-share]');
    if (!button) return;
    const sharePath = button.dataset.newsSharePath;
    const url = /^\/(?!\/)[\w/-]+\/$/.test(sharePath)
      ? new URL(sharePath, window.location.href)
      : new URL(window.location.pathname + `#noticia/${button.dataset.newsShare}`, window.location.href);
    url.search = '';
    const status = button.nextElementSibling;
    const fallback = status.nextElementSibling;
    const input = fallback.querySelector('input');
    status.textContent = '';
    input.value = url.href;
    fallback.hidden = false;
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = 'Link copiado.';
      fallback.hidden = true;
    } catch {
      status.textContent = 'Selecione e copie o endereço abaixo.';
      input.focus();
      input.select();
    }
  }

  function setupNewsReadMore(host) {
    const text = host.querySelector('#news-featured-text');
    const quotes = host.querySelector('#news-featured-quotes');
    const button = host.querySelector('.news-read-more');
    if (!button) return;

    const update = () => {
      // A seção começa oculta; o observer também mede quando ela é aberta.
      if (quotes || !text?.getClientRects().length) return;
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.hidden = !expanded && text.scrollHeight <= text.clientHeight + 1;
    };

    button.addEventListener('click', () => {
      const expanded = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(expanded));
      button.textContent = expanded ? 'Leia menos' : 'Leia mais';
      text?.classList.toggle('news-text-collapsed', !expanded);
      if (quotes) quotes.hidden = !expanded;
      // Recolher uma matéria longa mantém o controle visível e o foco no botão.
      if (!expanded && button.getBoundingClientRect().bottom < 0) {
        button.scrollIntoView({ block: 'nearest' });
      }
      update();
    });

    if (quotes) return;
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(update);
      observer.observe(text);
    } else {
      window.addEventListener('resize', update);
      new MutationObserver(update).observe(document.getElementById('noticias'), {
        attributes: true, attributeFilter: ['class']
      });
    }
    update();
  }

  function docCard(item) {
    const file = safeUrl(item.arquivo);
    const relatedButtons = relatedLinkButtons(item);
    const downloadButton = file ? actionButton({
      label: item.arquivo_label || 'Baixar documento',
      url: item.arquivo,
      icon: 'download',
      download: true
    }) : '';
    const buttons = `${downloadButton}${relatedButtons}`;
    const documentKind = item.categoria || item.tipo || '';
    const icon = documentKind === 'Carta'
      ? 'file-signature'
      : (documentKind === 'Moção'
          ? 'scroll-text'
          : (documentKind === 'Documentos históricos' ? 'landmark' : 'globe'));
    return `<article class="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
      <div class="flex items-start gap-3">
        <div class="bg-indigo-100 text-indigo-700 p-2.5 rounded-lg shrink-0" aria-hidden="true"><i data-lucide="${icon}" class="w-5 h-5"></i></div>
        <div class="min-w-0 flex-1">
          <h4 class="font-bold text-slate-800 text-sm">${file ? `<a href="${file}" target="_blank" rel="noopener" class="hover:underline">${esc(item.title)}</a>` : esc(item.title)}</h4>
          ${item.date ? `<p class="text-[11px] text-slate-400 mt-1">${datePt(item.date)}</p>` : ''}
          ${item.descricao ? `<p class="text-xs text-slate-500 mt-2 leading-relaxed">${esc(item.descricao)}</p>` : ''}
          ${item.fonte ? `<p class="text-[11px] text-slate-400 mt-2">${esc(item.fonte)}</p>` : ''}
          ${buttons ? `<div class="flex flex-wrap gap-2 mt-3">${buttons}</div>` : ''}
        </div>
      </div>
    </article>`;
  }

  function renderBibliografia(items) {
    const host = document.getElementById('bibliografia-textos-grid');
    const section = document.getElementById('bibliografia-textos-section');
    const featured = document.getElementById('bibliografia-novidades');
    if (!host || !section || !featured) return;
    const visible = items.filter((item) => item && item.publicado !== false);
    const ordered = [...visible].sort((a, b) => String(b.incluido_em || '').localeCompare(String(a.incluido_em || '')));
    const card = (item, highlight = false) => `<article class="p-5 bg-white border border-slate-200 rounded-xl shadow-sm">
      ${highlight ? '<p class="text-xs font-bold uppercase tracking-wider mb-3" style="color:#3d7f8c">Novo no acervo</p>' : ''}
      <h4 class="font-bold text-slate-800 text-base">${esc(item.title)}</h4>
      <p class="text-sm text-slate-600 mt-2 leading-relaxed">${esc(item.referencia)}</p>
      ${item.contexto ? `<p class="text-sm text-slate-500 mt-3 leading-relaxed">${esc(item.contexto)}</p>` : ''}
      ${item.capitulo ? `<p class="text-sm text-slate-600 mt-3 leading-relaxed"><strong>${esc(item.autor_capitulo)}:</strong> ${esc(item.capitulo)} (p. ${esc(item.paginas)}).</p>` : ''}
      <div class="flex flex-wrap gap-2 mt-4">${actionButton({ label: 'Ler livro completo (PDF)', url: item.arquivo, icon: 'book-open' })}${item.pagina_pdf ? actionButton({ label: `Ir ao capítulo de ${item.autor_capitulo || 'destaque'}`, url: `${item.arquivo}#page=${Number(item.pagina_pdf)}`, icon: 'file-text' }) : ''}${actionButton({ label: 'Baixar PDF', url: item.arquivo, icon: 'file-down', download: true })}</div>
    </article>`;
    host.innerHTML = ordered.map((item) => card(item)).join('');
    section.classList.toggle('hidden', !ordered.length);
    const updateHighlights = () => {
      const today = todayInBrasilia();
      const highlights = ordered.filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.incluido_em || '') && /^\d{4}-\d{2}-\d{2}$/.test(item.destaque_ate || '') && item.incluido_em <= today && item.destaque_ate >= today);
      featured.innerHTML = highlights.map((item) => card(item, true)).join('');
      featured.classList.toggle('hidden', !highlights.length);
      try { if (window.lucide) window.lucide.createIcons(); } catch (_) {}
    };
    updateHighlights();
    // A expiração também funciona em abas que continuam abertas após a meia-noite.
    window.setInterval(updateHighlights, 60000);
  }

  function renderDocumentos(items) {
    const visiveis = items.filter((item) => item && item.publicado !== false);
    if (!visiveis.length) return;

    const ordered = [...visiveis].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    // “Recentes” é uma vitrine das inclusões mais novas no portal, não dos
    // documentos historicamente mais novos. O Decap acrescenta novos itens ao
    // fim da lista; a inversão os coloca no topo. Nas rubricas, continua valendo
    // a ordenação pela data do próprio documento.
    const recentes = visiveis.filter((item) => item.recente === true).reverse();
    const internacionais = ordered.filter((item) => item.categoria === 'Documentos internacionais');

    const recentSection = document.getElementById('documentos-recentes-section');
    const recentGrid = document.getElementById('documentos-recentes-grid');
    if (recentSection && recentGrid && recentes.length) {
      recentGrid.innerHTML = recentes.map(docCard).join('');
      recentSection.classList.remove('hidden');
    }

    const intHost = document.getElementById('documentos-internacionais-dinamicos');
    if (intHost && internacionais.length) {
      intHost.innerHTML = internacionais.map(docCard).join('');
    }

    const categoryHost = document.getElementById('documentos-categorias-dinamicas');
    if (categoryHost) {
      const categories = [
        { key: 'Carta', label: 'Cartas' },
        { key: 'Moção', label: 'Moções' },
        { key: 'Documentos históricos', label: 'Documentos históricos' },
        { key: 'Outro', label: 'Outros documentos' }
      ];
      const knownCategories = new Set(categories.map((category) => category.key).concat('Documentos internacionais'));
      const groups = categories.map((category) => {
        const categoryItems = ordered.filter((item) => {
          const itemCategory = String(item.categoria || '').trim();
          if (category.key === 'Outro') return !knownCategories.has(itemCategory) || itemCategory === 'Outro';
          return itemCategory === category.key;
        });
        if (!categoryItems.length) return '';
        return `<section class="document-category-group" data-document-category="${esc(category.key)}">
          <h3 class="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">${esc(category.label)}</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${categoryItems.map(docCard).join('')}</div>
        </section>`;
      }).join('');
      categoryHost.innerHTML = groups;
      categoryHost.classList.toggle('hidden', !groups);
    }
  }

  function videoEmbedUrl(value) {
    const raw = rawSafeUrl(value);
    if (!/^https?:\/\//i.test(raw)) return '';

    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      let videoId = '';

      if (host === 'youtu.be') {
        videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
      } else if (['youtube.com', 'm.youtube.com', 'youtube-nocookie.com'].includes(host)) {
        if (parsed.pathname === '/watch') videoId = parsed.searchParams.get('v') || '';
        if (!videoId && /^\/(embed|shorts)\//.test(parsed.pathname)) {
          videoId = parsed.pathname.split('/').filter(Boolean)[1] || '';
        }
      }

      if (/^[a-zA-Z0-9_-]{6,}$/.test(videoId)) {
        return `https://www.youtube-nocookie.com/embed/${videoId}`;
      }

      if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const vimeoId = parsed.pathname.split('/').filter(Boolean).find((part) => /^\d+$/.test(part));
        if (vimeoId) return `https://player.vimeo.com/video/${vimeoId}`;
      }

      return parsed.href;
    } catch (_) {
      return '';
    }
  }

  function autoplayVideoUrl(value) {
    const raw = videoEmbedUrl(value);
    if (!raw) return '';
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      parsed.searchParams.set('autoplay', host.includes('youtube') || host.includes('vimeo') ? '1' : 'true');
      return parsed.href;
    } catch (_) {
      return raw;
    }
  }

  function videoFrame(embed, title, autoplay = false) {
    const src = safeUrl(autoplay ? autoplayVideoUrl(embed) : videoEmbedUrl(embed));
    if (!src) return '';
    return `<iframe src="${src}" title="${esc(title)}" class="absolute inset-0 w-full h-full border-0" loading="lazy" allow="accelerometer; autoplay *; clipboard-write; encrypted-media *; fullscreen *; gyroscope; picture-in-picture *; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen webkitallowfullscreen mozallowfullscreen></iframe>`;
  }

  function videoFullscreenButton(title) {
    const safeTitle = esc(title || 'vídeo');
    return `<button type="button" class="portal-video-fullscreen absolute top-3 right-3 z-20 inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-white/25 bg-black/70 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur-sm transition hover:bg-black/85 focus:outline-none focus:ring-2 focus:ring-white" data-video-fullscreen aria-label="Exibir ${safeTitle} em tela cheia" aria-pressed="false"><i data-lucide="maximize-2" data-video-enter-icon class="w-4 h-4" aria-hidden="true"></i><i data-lucide="minimize-2" data-video-exit-icon class="hidden w-4 h-4" aria-hidden="true"></i><span data-video-fullscreen-label>Tela cheia</span></button>`;
  }

  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function updateVideoFullscreenControls() {
    document.querySelectorAll('[data-video-shell]').forEach((shell) => {
      const expanded = fullscreenElement() === shell || shell.classList.contains('portal-video-expanded');
      const control = shell.querySelector('[data-video-fullscreen]');
      if (!control) return;
      const label = control.querySelector('[data-video-fullscreen-label]');
      const enterIcon = control.querySelector('[data-video-enter-icon]');
      const exitIcon = control.querySelector('[data-video-exit-icon]');
      control.setAttribute('aria-pressed', expanded ? 'true' : 'false');
      control.setAttribute('aria-label', expanded ? 'Sair da tela cheia' : 'Exibir o vídeo em tela cheia');
      if (label) label.textContent = expanded ? 'Sair da tela cheia' : 'Tela cheia';
      if (enterIcon) enterIcon.classList.toggle('hidden', expanded);
      if (exitIcon) exitIcon.classList.toggle('hidden', !expanded);
    });
  }

  function enterViewportFullscreen(shell) {
    document.querySelectorAll('.portal-video-expanded').forEach((expandedShell) => {
      expandedShell.classList.remove('portal-video-expanded');
    });
    shell.classList.add('portal-video-expanded');
    document.documentElement.classList.add('portal-video-lock');
    updateVideoFullscreenControls();
  }

  function exitViewportFullscreen(shell) {
    if (shell) shell.classList.remove('portal-video-expanded');
    if (!document.querySelector('.portal-video-expanded')) {
      document.documentElement.classList.remove('portal-video-lock');
    }
    updateVideoFullscreenControls();
  }

  function multimediaCard(item) {
    const url = safeUrl(item.url);
    const image = safeUrl(item.imagem);
    const isVideo = String(item.tipo || '').toLocaleLowerCase('pt-BR') === 'vídeo';
    const embed = isVideo ? videoEmbedUrl(item.embed_url || item.url) : '';
    const meta = [item.plataforma, item.duracao, datePt(item.date)].filter(Boolean).map(esc).join(' · ');
    const embeddedMedia = embed ? `<div class="aspect-video relative overflow-hidden bg-slate-950" data-video-shell data-video-title="${esc(item.title)}">${image ? `<button type="button" class="absolute inset-0 w-full h-full flex items-center justify-center group text-left" data-video-embed="${safeUrl(embed)}" data-video-title="${esc(item.title)}" aria-label="Reproduzir ${esc(item.title)}"><img src="${image}" alt="${esc(item.imagem_alt || '')}" class="absolute inset-0 w-full h-full object-cover"><span class="absolute inset-0 bg-black/25 group-hover:bg-black/35 transition" aria-hidden="true"></span><span class="absolute top-3 left-3 inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/95 bg-black/55 px-2 py-1 rounded"><i data-lucide="video" class="w-3.5 h-3.5"></i>${esc(item.plataforma || 'Vídeo')}</span><span class="relative z-10 w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg group-hover:scale-105 transition" aria-hidden="true"><i data-lucide="play" class="w-8 h-8 ml-1" style="color:#3d7f8c;"></i></span></button>` : videoFrame(embed, item.title)}${videoFullscreenButton(item.title)}</div>` : '';
    return `<article class="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      ${item.destaque ? '<div class="px-4 py-2 text-white text-[10px] font-bold uppercase tracking-wider" style="background-color:#4B9DAB;">Conteúdo em destaque</div>' : ''}
      ${embeddedMedia || (url ? `<a href="${url}"${newTabAttrs(item.nova_aba)} class="aspect-video relative flex items-center justify-center group overflow-hidden" style="background:#142d31;" aria-label="Acessar ${esc(item.title)}">${image ? `<img src="${image}" alt="${esc(item.imagem_alt || '')}" class="absolute inset-0 w-full h-full object-cover">` : ''}${image ? '<div class="absolute inset-0 bg-black/20"></div>' : ''}<div class="absolute top-3 left-3 inline-flex items-center gap-1.5 text-[10px] font-semibold text-white/90 bg-black/45 px-2 py-1 rounded"><i data-lucide="${isVideo ? 'video' : 'external-link'}" class="w-3.5 h-3.5"></i>${esc(item.plataforma || item.tipo || 'Multimídia')}</div><div class="relative z-10 w-16 h-16 rounded-full bg-white flex items-center justify-center shadow-lg group-hover:scale-105 transition"><i data-lucide="${isVideo ? 'play' : 'arrow-up-right'}" class="w-8 h-8${isVideo ? ' ml-1' : ''}" style="color:#3d7f8c;"></i></div></a>` : `<div class="aspect-video relative flex items-center justify-center overflow-hidden" style="background:#142d31;">${image ? `<img src="${image}" alt="${esc(item.imagem_alt || '')}" class="absolute inset-0 w-full h-full object-cover">` : '<i data-lucide="image" class="w-10 h-10 text-white/70"></i>'}</div>`)}
      <div class="p-5">
        <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded" style="background:#e8f2f4;color:#3d7f8c">${esc(item.tipo || 'Vídeo')}</span>
        <h3 class="font-bold text-slate-800 mt-2 leading-snug">${esc(item.title)}</h3>
        ${meta ? `<p class="text-[11px] text-slate-400 mt-1">${meta}</p>` : ''}
        ${item.descricao ? `<p class="text-xs text-slate-500 mt-2 leading-relaxed">${esc(item.descricao)}</p>` : ''}
        ${item.fonte ? `<p class="text-[11px] text-slate-400 mt-2">Fonte: ${esc(item.fonte)}</p>` : ''}
        ${url ? `<a href="${url}"${newTabAttrs(item.nova_aba)} class="inline-flex items-center gap-2 text-xs font-semibold mt-4 hover:underline" style="color:#3d7f8c"><i data-lucide="external-link" class="w-4 h-4"></i>${esc(item.link_label || (isVideo ? 'Abrir página oficial' : 'Acessar conteúdo'))}</a>` : ''}
      </div>
    </article>`;
  }

  function renderMultimidia(items) {
    const host = document.getElementById('multimidia-dinamica');
    const visiveis = items.filter((item) => item && item.publicado !== false);
    if (!host || !visiveis.length) return;
    const ordered = [...visiveis].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const mediaGroups = [
      { type: 'Vídeo', label: 'Vídeos' },
      { type: 'Podcast', label: 'Podcasts' },
      { type: 'Entrevista', label: 'Entrevistas' },
      { type: 'Áudio', label: 'Áudios' },
      { type: 'Galeria de fotos', label: 'Galerias de fotos' },
      { type: 'Outro', label: 'Outros conteúdos' }
    ];
    const knownTypes = new Set(mediaGroups.map((group) => group.type));
    host.innerHTML = mediaGroups.map((group) => {
      const groupItems = ordered.filter((item) => {
        const itemType = String(item.tipo || '').trim();
        if (group.type === 'Outro') return !knownTypes.has(itemType) || itemType === 'Outro';
        return itemType === group.type;
      });
      if (!groupItems.length) return '';
      return `<section class="multimedia-category-group" data-multimedia-category="${esc(group.type)}">
        <h3 class="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">${esc(group.label)}</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">${groupItems.map(multimediaCard).join('')}</div>
      </section>`;
    }).join('');

    host.querySelectorAll('[data-video-embed]').forEach((button) => {
      button.addEventListener('click', () => {
        const shell = button.closest('[data-video-shell]');
        if (!shell) return;
        if (window.PortalAnalytics) {
          window.PortalAnalytics.event('video/reproduzir', button.dataset.videoTitle || 'Vídeo reproduzido');
        }
        const frame = videoFrame(button.dataset.videoEmbed, button.dataset.videoTitle || 'Vídeo', true);
        if (frame) {
          shell.innerHTML = `${frame}${videoFullscreenButton(button.dataset.videoTitle || 'Vídeo')}`;
          try { if (window.lucide) window.lucide.createIcons(); } catch (_) {}
          updateVideoFullscreenControls();
        }
      }, { once: true });
    });

    host.addEventListener('click', async (event) => {
      const control = event.target.closest('[data-video-fullscreen]');
      if (!control || !host.contains(control)) return;
      const shell = control.closest('[data-video-shell]');
      if (!shell) return;
      const videoTitle = shell.dataset.videoTitle || 'Vídeo';

      if (shell.classList.contains('portal-video-expanded')) {
        exitViewportFullscreen(shell);
        if (window.PortalAnalytics) window.PortalAnalytics.event('video/sair-tela-cheia', videoTitle);
        return;
      }

      const activeFullscreen = fullscreenElement();
      if (activeFullscreen === shell) {
        const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
        if (exitFullscreen) {
          try { await exitFullscreen.call(document); } catch (_) { exitViewportFullscreen(shell); }
        }
        if (window.PortalAnalytics) window.PortalAnalytics.event('video/sair-tela-cheia', videoTitle);
        return;
      }

      const requestFullscreen = shell.requestFullscreen || shell.webkitRequestFullscreen || shell.webkitRequestFullScreen;
      if (!requestFullscreen) {
        enterViewportFullscreen(shell);
        if (window.PortalAnalytics) window.PortalAnalytics.event('video/tela-cheia', videoTitle);
        return;
      }

      try {
        await requestFullscreen.call(shell);
        updateVideoFullscreenControls();
        if (window.PortalAnalytics) window.PortalAnalytics.event('video/tela-cheia', videoTitle);
      } catch (_) {
        enterViewportFullscreen(shell);
        if (window.PortalAnalytics) window.PortalAnalytics.event('video/tela-cheia', videoTitle);
      }
    });

    document.addEventListener('fullscreenchange', updateVideoFullscreenControls);
    document.addEventListener('webkitfullscreenchange', updateVideoFullscreenControls);
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const expandedShell = document.querySelector('.portal-video-expanded');
      if (expandedShell) exitViewportFullscreen(expandedShell);
    });

    const badge = document.getElementById('multimidia-em-construcao');
    const placeholders = document.querySelectorAll('.multimidia-placeholder');
    const placeholderGrid = document.getElementById('multimidia-grid');
    if (badge) badge.classList.add('hidden');
    placeholders.forEach((el) => el.classList.add('hidden'));
    if (placeholderGrid) placeholderGrid.classList.add('hidden');
  }

  function dadosAcompanhamento(item) {
    const grupo = item.acompanhamento;
    const dados = {};
    ['status', 'resposta', 'resposta_data', 'destaque'].forEach((campo) => {
      dados[campo] = grupo && Object.prototype.hasOwnProperty.call(grupo, campo) ? grupo[campo] : item[campo];
    });
    return dados;
  }

  function renderManifestacoes(items) {
    const host = document.getElementById('manifestacoes-publicadas');
    if (!host) return;

    const publicados = [...items]
      .filter((item) => item && item.publicado !== false && item.title && item.texto)
      .sort((a, b) => {
        if (Boolean(dadosAcompanhamento(a).destaque) !== Boolean(dadosAcompanhamento(b).destaque)) return dadosAcompanhamento(a).destaque ? -1 : 1;
        return String(b.date || '').localeCompare(String(a.date || ''));
      });

    if (!publicados.length) return;

    host.innerHTML = publicados.map((item) => {
      const local = [item.instituicao, item.local].filter(Boolean).map(esc).join(' · ');
      const meta = [datePt(item.date), local].filter(Boolean).join(' · ');
      const texto = esc(item.texto).replace(/\n/g, '<br>');
      const acompanhamento = dadosAcompanhamento(item);
      const resposta = acompanhamento.resposta ? esc(acompanhamento.resposta).replace(/\n/g, '<br>') : '';
      return `<article class="rounded-xl border border-slate-200 bg-white p-5 md:p-6 shadow-sm">
        <div class="flex flex-wrap items-center gap-2 mb-3">
          <span class="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded" style="background:#e8f2f4;color:#3d7f8c">${esc(item.categoria || 'Manifestação')}</span>
          ${acompanhamento.status ? `<span class="text-[10px] font-semibold px-2 py-1 rounded bg-slate-100 text-slate-600">${esc(acompanhamento.status)}</span>` : ''}
          ${acompanhamento.destaque ? '<span class="text-[10px] font-semibold px-2 py-1 rounded bg-amber-50 text-amber-700">Em destaque</span>' : ''}
        </div>
        <h4 class="text-lg font-bold text-slate-800">${esc(item.title)}</h4>
        ${meta ? `<p class="mt-1 text-xs text-slate-500">${meta}</p>` : ''}
        <p class="mt-4 text-sm leading-relaxed text-slate-700">${texto}</p>
        ${item.autor_exibicao ? `<p class="mt-4 text-xs text-slate-500">Identificação: ${esc(item.autor_exibicao)}</p>` : ''}
        ${resposta ? `<div class="mt-5 rounded-lg border border-teal-100 bg-teal-50 p-4"><p class="text-xs font-bold uppercase tracking-wider mb-2" style="color:#3d7f8c">Resposta ou atualização</p><p class="text-sm leading-relaxed text-slate-700">${resposta}</p>${acompanhamento.resposta_data ? `<p class="mt-2 text-xs text-slate-500">${datePt(acompanhamento.resposta_data)}</p>` : ''}</div>` : ''}
      </article>`;
    }).join('');
  }

  function renderConselhoCurador(items, publicado) {
    const host = document.getElementById('conselho-curador-lista');
    const nav = document.getElementById('conselho-curador-nav');
    if (!host || !nav) return;
    nav.classList.add('hidden');
    host.innerHTML = '';
    if (publicado !== true) return;

    const integrantes = [...items]
      .filter((item) => item && item.ativo !== false && item.nome)
      .sort((a, b) => {
        const ordemA = Number.isFinite(Number(a.ordem)) ? Number(a.ordem) : 9999;
        const ordemB = Number.isFinite(Number(b.ordem)) ? Number(b.ordem) : 9999;
        return ordemA - ordemB || String(a.nome).localeCompare(String(b.nome), 'pt-BR');
      });

    if (!integrantes.length) return;

    const councilGroups = [
      { key: 'Conselheiros', icon: 'user-round-check' },
      { key: 'Entidades', icon: 'building-2' },
      { key: 'Coordenação e projeto editorial do portal', icon: 'pen-line' }
    ];
    host.innerHTML = councilGroups.map((group) => {
      const groupItems = integrantes.filter((item) => (item.grupo || 'Conselheiros') === group.key);
      if (!groupItems.length) return '';
      const cards = groupItems.map((item) => {
        const link = safeUrl(item.link);
        return `<article class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div class="flex items-start gap-3">
            <div class="shrink-0 rounded-lg bg-teal-50 p-2.5" style="color:#3d7f8c"><i data-lucide="${group.icon}" class="w-5 h-5"></i></div>
            <div class="min-w-0">
              <h4 class="font-bold text-slate-800">${esc(item.nome)}</h4>
              ${item.entidade ? `<p class="mt-1 text-sm font-medium" style="color:#3d7f8c">${esc(item.entidade)}</p>` : ''}
              ${item.funcao ? `<p class="mt-1 text-xs text-slate-500">${esc(item.funcao)}</p>` : ''}
              ${item.bio ? `<p class="mt-3 text-sm leading-relaxed text-slate-600">${esc(item.bio)}</p>` : ''}
              ${link ? `<a href="${link}" target="_blank" rel="noopener" class="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold hover:underline" style="color:#3d7f8c"><i data-lucide="external-link" class="w-3.5 h-3.5 shrink-0"></i>${esc(item.link_label || 'Saiba mais')}</a>` : ''}
            </div>
          </div>
        </article>`;
      }).join('');
      return `<section class="md:col-span-2">
        <h3 class="mb-3 px-1 text-sm font-bold uppercase tracking-wider text-slate-500">${esc(group.key)}</h3>
        <div class="grid gap-4 md:grid-cols-2">${cards}</div>
      </section>`;
    }).join('');

    nav.classList.remove('hidden');
  }

  function setupNewsletter(config) {
    if (window.PortalCampaign) window.PortalCampaign.setup(config);
  }

  async function init() {
    // Conselho e configuração são pequenos e controlam um item do menu. Eles
    // são processados assim que chegam, sem esperar notícias, documentos,
    // multimídia e manifestações terminarem de carregar.
    const configuracaoPromise = fetchJson(DATA.configuracao);
    const conselhoPromise = Promise.all([
      fetchItems(DATA.conselhoCurador),
      configuracaoPromise
    ]).then(([conselhoCurador, configuracao]) => {
      renderConselhoCurador(conselhoCurador, configuracao.conselho_publicado);
    });

    const [noticias, documentos, bibliografia, multimidia, manifestacoes, configuracao] = await Promise.all([
      fetchItems(DATA.noticias),
      fetchItems(DATA.documentos),
      fetchItems(DATA.bibliografia),
      fetchItems(DATA.multimidia),
      fetchItems(DATA.manifestacoes),
      configuracaoPromise
    ]);
    renderNoticias(noticias);
    renderDocumentos(documentos);
    renderBibliografia(bibliografia);
    renderMultimidia(multimidia);
    renderManifestacoes(manifestacoes);
    await conselhoPromise;
    setupNewsletter(configuracao);
    try { if (window.lucide) window.lucide.createIcons(); } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();


