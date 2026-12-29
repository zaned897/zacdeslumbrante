import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { ChatContainer } from './components/ChatContainer';
import { planDisplayText } from './components/app/planDisplayText';
import { GoogleMapsPanel } from './components/GoogleMapsPanel';
import { KnowledgeBaseModal } from './components/KnowledgeBaseModal';
import { ItineraryModal } from './components/ItineraryModal';
import { AppHeader } from './components/app/AppHeader';
import { BottomTabBar } from './components/app/BottomTabBar';
import { BadgesScreen } from './components/app/BadgesScreen';
import { PlansScreen } from './components/app/PlansScreen';
import { TeamScreen } from './components/team/TeamScreen';
import { PetScreen } from './components/pet/PetScreen';
import { AppTab, goToTab, tabFromHash } from './components/app/tabs';
import { Onboarding, shouldShowOnboarding } from './components/app/Onboarding';
import { Language, ChatMessage, Place, KnowledgeBaseURL } from './types';
import { getStoredKnowledgeBase, saveStoredKnowledgeBase, resetKnowledgeBase } from './data/knowledgeBase';
import { ZACATECAS_PLACES } from './data/places';
import { TRANSLATIONS } from './data/i18n';
import { activeSeason } from './data/seasons';
import { AccountAvatarButton } from './components/account/AccountAvatarButton';
import { AccountSheet } from './components/account/AccountSheet';
import { SUGGESTED_ITINERARIES } from './data/itineraries';
import type { MapPlan } from './scene3d/mapPlan';
import { PLAN_LINK_PARAM, decodePlan, planUrl, type PlanParams } from './data/planLink';
import { readLastPlan, saveLastPlan, type LastPlan } from './progress/lastPlan';
import { PlanBuilderSheet } from './components/app/PlanBuilderSheet';
import type { PlanWanted } from './data/todayAgenda';
import { usePrivacyGate } from './components/app/PrivacySheet';
import { AGENT_WALK_ID, type AgentPlan } from './data/agentPlan';
import { startWalkNow } from './pet/walkNow';

/** Plan que la ciudad 3D muestra (#168): de un itinerario (con su día) o de una liga compartida (#169). */
interface ActivePlan {
  plan: MapPlan;
  params: PlanParams;
  itineraryId?: string;
  dayIndex?: number;
}

const sharedTitle = () => ({ es: TRANSLATIONS.es.planSharedTitle, en: TRANSLATIONS.en.planSharedTitle });

/** `/?plan=…#3d` al abrir la app: el plan de la liga, o 'broken' si la liga ya no sirve (#169). */
function planFromUrl(): ActivePlan | 'broken' | null {
  const text = new URLSearchParams(window.location.search).get(PLAN_LINK_PARAM);
  if (text === null) return null;
  const shared = decodePlan(text, ZACATECAS_PLACES.map((p) => p.id));
  if (!shared) return 'broken';
  return { plan: { id: `liga:${text}`, title: sharedTitle(), placeIds: shared.placeIds }, params: shared.params };
}

/** El plan del agente (#167) en la ciudad: sus paradas en orden; los puestos, que no están en el catálogo, llevan su ubicación. */
function agentMapPlan(plan: AgentPlan, params: PlanParams): ActivePlan {
  return {
    plan: {
      id: `agente:${plan.at}:${plan.stops.map((s) => s.placeId).join('~')}`,
      title: { es: TRANSLATIONS.es.planResultTitle, en: TRANSLATIONS.en.planResultTitle },
      placeIds: plan.stops.map((s) => s.placeId),
      places: plan.stops
        .filter((s) => !ZACATECAS_PLACES.some((p) => p.id === s.placeId))
        .map((s) => ({ id: s.placeId, name: s.name.en, nameEs: s.name.es, lat: s.lat, lng: s.lng })),
    },
    params,
  };
}

function fromLastPlan(last: LastPlan): ActivePlan {
  return {
    plan: { id: `ultimo:${last.updatedAt}`, title: last.title, placeIds: last.placeIds, ...(last.places ? { places: last.places } : {}) },
    params: last.params,
    itineraryId: last.itineraryId,
    dayIndex: last.dayIndex,
  };
}

function itineraryPlan(itineraryId: string, dayIndex: number): ActivePlan | null {
  const it = SUGGESTED_ITINERARIES.find((x) => x.id === itineraryId);
  const day = it?.days[dayIndex];
  if (!it || !day) return null;
  const many = it.days.length > 1;
  return {
    itineraryId,
    dayIndex,
    params: {},
    plan: {
      id: `${itineraryId}:${dayIndex}`,
      title: {
        es: many ? `${it.titleEs} · Día ${day.dayNumber}` : it.titleEs,
        en: many ? `${it.titleEn} · Day ${day.dayNumber}` : it.titleEn,
      },
      placeIds: day.stops.map((s) => s.placeId),
    },
  };
}

// El motor 3D (three.js / Cesium) pesa: solo se descarga al abrir la pestaña.
const Map3DView = lazy(() => import('./components/Map3DView').then((m) => ({ default: m.Map3DView })));

export default function App() {
  // Localization: default es (es-MX)
  const [language, setLanguage] = useState<Language>(() => {
    return (localStorage.getItem('zacatecas_lang') as Language) || 'es';
  });

  // Pestaña activa (barra inferior), sincronizada con el hash de la URL
  const [tab, setTab] = useState<AppTab>(() => tabFromHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setTab(tabFromHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  // Con una liga de plan (#169) se va directo al plan; la bienvenida queda para la próxima visita.
  const [showOnboarding, setShowOnboarding] = useState<boolean>(
    () => shouldShowOnboarding() && !new URLSearchParams(window.location.search).has(PLAN_LINK_PARAM),
  );

  // UI Panels state
  // El mapa del chat queda oculto por defecto; se abre con su botón en el encabezado.
  const [isMapOpen, setIsMapOpen] = useState<boolean>(false);
  const [mapSplitRatio, setMapSplitRatio] = useState<'50-50' | 'full'>('50-50');

  // Modals state
  const [isKnowledgeModalOpen, setIsKnowledgeModalOpen] = useState(false);
  const [isItineraryModalOpen, setIsItineraryModalOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  // «Arma tu paseo» (#167): abierta desde la tarjeta de la mascota o desde Planes; `start` solo si hay jugador.
  // `wanted`: el evento de «Hoy en Zacatecas» que se quiere en el paseo (#163).
  const [planBuilder, setPlanBuilder] = useState<{ start: { lat: number; lng: number } | null; wanted?: PlanWanted } | null>(null);
  // «Empezar»: al llegar a la ciudad se entra a Explorar, como «Salir» de la mascota.
  const [exploreRequest, setExploreRequest] = useState(false);
  const privacy = usePrivacyGate(language);
  const closeAccount = useCallback(() => setIsAccountOpen(false), []);
  const [initialItineraryId, setInitialItineraryId] = useState<string | undefined>(undefined);
  const [initialDayIndex, setInitialDayIndex] = useState(0);
  // Liga compartida (#169), leída una vez al abrir: `?plan=` carga ese plan en la ciudad.
  const [linkPlan] = useState(planFromUrl);
  // Botón «Compartir» detrás de `?compartir=1` hasta que la propuesta M le dé lugar.
  const [canShare] = useState(() => new URLSearchParams(window.location.search).get('compartir') === '1');
  // El último plan guardado antes de esta visita: se ofrece al volver, si no llegó uno por liga.
  const [lastPlan] = useState(() => (linkPlan ? null : readLastPlan()));
  // Aviso corto en la ciudad (liga copiada, liga rota).
  const [planFlash, setPlanFlash] = useState<{ text: string; at: number } | null>(() =>
    linkPlan === 'broken' ? { text: TRANSLATIONS[language].planLinkBroken, at: Date.now() } : null,
  );
  // Plan en el mapa (#168): mientras exista, la ciudad 3D muestra solo ese recorrido.
  const [mapPlan, setMapPlan] = useState<ActivePlan | null>(() => (linkPlan && linkPlan !== 'broken' ? linkPlan : null));
  useEffect(() => {
    if (linkPlan === null) return;
    // La liga ya se leyó: se quita de la barra para que recargar o compartir la pantalla no la arrastre.
    const params = new URLSearchParams(window.location.search);
    params.delete(PLAN_LINK_PARAM);
    const search = params.toString();
    history.replaceState(null, '', window.location.pathname + (search ? `?${search}` : '') + window.location.hash);
    if (linkPlan !== 'broken') goToTab('3d');
  }, [linkPlan]);
  // El último plan queda en el dispositivo (y en la cuenta, si hay) para ofrecerlo al volver.
  useEffect(() => {
    if (!mapPlan) return;
    saveLastPlan({
      title: mapPlan.plan.title,
      placeIds: mapPlan.plan.placeIds,
      params: mapPlan.params,
      ...(mapPlan.plan.places?.length ? { places: mapPlan.plan.places } : {}),
      ...(mapPlan.itineraryId !== undefined ? { itineraryId: mapPlan.itineraryId, dayIndex: mapPlan.dayIndex } : {}),
    });
  }, [mapPlan]);
  // Al salir de la ciudad (con «Salir del plan» o con la barra), el plan se cierra; si se vuelve a
  // Planes, el itinerario y el día siguen seleccionados.
  useEffect(() => {
    if (tab === '3d' || !mapPlan) return;
    if (tab === 'plans' && mapPlan.itineraryId !== undefined) {
      setInitialItineraryId(mapPlan.itineraryId);
      setInitialDayIndex(mapPlan.dayIndex ?? 0);
      setIsItineraryModalOpen(true);
    }
    setMapPlan(null);
  }, [tab, mapPlan]);

  // Knowledge base state (26 official URLs)
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseURL[]>(() => {
    return getStoredKnowledgeBase();
  });

  // Places and Map spatial selection
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [highlightedPlaceIds, setHighlightedPlaceIds] = useState<string[]>([]);

  // Chat conversation state
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const stored = localStorage.getItem('zacatecas_chat_history_v1');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Temporada activa (#75): tiñe chat y hojas con su acento vía CSS
  const season = activeSeason(new Date());
  useEffect(() => {
    const root = document.documentElement;
    if (season) {
      root.dataset.temporada = season.id;
      root.style.setProperty('--temporada', season.accent);
    } else {
      delete root.dataset.temporada;
      root.style.removeProperty('--temporada');
    }
  }, [season?.id, season?.accent]);

  // Sync language with localStorage and html lang attribute
  useEffect(() => {
    localStorage.setItem('zacatecas_lang', language);
    document.documentElement.lang = language;
  }, [language]);

  // Sync messages with localStorage
  useEffect(() => {
    try {
      localStorage.setItem('zacatecas_chat_history_v1', JSON.stringify(messages));
    } catch (e) {
      console.warn('Storage quota limit reached:', e);
    }
  }, [messages]);

  // Handle Knowledge Base modifications
  const handleToggleUrl = (id: string) => {
    const updated = knowledgeBase.map((item) =>
      item.id === id ? { ...item, isEnabled: !item.isEnabled } : item
    );
    setKnowledgeBase(updated);
    saveStoredKnowledgeBase(updated);
  };

  const handleAddCustomUrl = (title: string, url: string) => {
    const newItem: KnowledgeBaseURL = {
      id: `custom-${Date.now()}`,
      title,
      url,
      category: 'custom',
      isEnabled: true,
      lastVerified: new Date().toISOString().split('T')[0],
      description: 'Fuente externa añadida manualmente por el usuario.',
    };
    const updated = [newItem, ...knowledgeBase];
    setKnowledgeBase(updated);
    saveStoredKnowledgeBase(updated);
  };

  const handleResetKnowledgeBase = () => {
    const defaultList = resetKnowledgeBase();
    setKnowledgeBase(defaultList);
  };

  // Chat Send & Streaming Logic via SSE
  // Llena un mensaje del asistente con la respuesta en streaming: breve al preguntar, completa al «Ampliar» (#158).
  const streamAnswer = useCallback(
    async (
      assistantMsgId: string,
      question: string,
      history: ChatMessage[],
      brief: boolean,
    ): Promise<{ status: 'done' | 'aborted' | 'error'; received: boolean }> => {
      setIsStreaming(true);
      let status: 'done' | 'aborted' | 'error' = 'done';
      let received = false;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const activeUrls = knowledgeBase
          .filter((k) => k.isEnabled)
          .map((k) => k.url);

        const response = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: question,
            history: history.slice(-6),
            language,
            activeKnowledgeUrls: activeUrls,
            brief,
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          throw new Error(`Server returned ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let rawContent = '';
        let accumulatedContent = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data: ')) continue;
            const dataStr = trimmed.slice(6);

            if (dataStr === '[DONE]') {
              break;
            }

            try {
              const parsed = JSON.parse(dataStr);
              if (Array.isArray(parsed.sources)) {
                // Fragmentos recuperados de la base de conocimientos: numerados igual que las citas [n] del texto
                const citations = (parsed.sources as { n: number; title: string; url: string; fetchedAt: string }[])
                  .sort((a, b) => a.n - b.n)
                  .map((s) => ({ title: s.title, url: s.url, verificationDate: s.fetchedAt }));
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantMsgId ? { ...m, citations } : m))
                );
              } else if (parsed.chunk) {
                rawContent += parsed.chunk;
                accumulatedContent = planDisplayText(rawContent);
                received = true;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: accumulatedContent, isStreaming: true }
                      : m
                  )
                );
              } else if (parsed.error) {
                status = 'error';
                accumulatedContent = `${planDisplayText(rawContent, TRANSLATIONS[language].chatPlanRecovery)}\n\n⚠️ ${parsed.error}`;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: accumulatedContent, isError: true }
                      : m
                  )
                );
              }
            } catch {
              // Raw string chunk fallback
              rawContent += dataStr;
              accumulatedContent = planDisplayText(rawContent);
              received = true;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId
                    ? { ...m, content: accumulatedContent, isStreaming: true }
                    : m
                )
              );
            }
          }
        }

        // Finalize message
        if (status !== 'error') {
          accumulatedContent = planDisplayText(rawContent, TRANSLATIONS[language].chatPlanRecovery);
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId ? { ...m, content: accumulatedContent, isStreaming: false } : m
          )
        );

        // Check for spatial mentions to highlight on map
        const foundPlaceIds = ZACATECAS_PLACES.filter(
          (p) =>
            accumulatedContent.toLowerCase().includes(p.nameEs.toLowerCase()) ||
            accumulatedContent.toLowerCase().includes(p.name.toLowerCase()) ||
            (p.puebloMagico && accumulatedContent.toLowerCase().includes(p.puebloMagico.toLowerCase()))
        ).map((p) => p.id);

        if (foundPlaceIds.length > 0) {
          setHighlightedPlaceIds(foundPlaceIds);
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') {
          status = 'aborted';
          console.log('Stream aborted by user');
        } else {
          status = 'error';
          console.error('Chat stream error:', err);
          const errText =
            language === 'es'
              ? '\n\n⚠️ Hubo un error de conexión al consultar el asistente. Por favor intenta de nuevo.'
              : '\n\n⚠️ Connection error while reaching the assistant. Please try again.';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsgId
                ? { ...m, content: m.content + errText, isStreaming: false, isError: true }
                : m
            )
          );
        }
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
      return { status, received };
    },
    [knowledgeBase, language]
  );

  const handleSendMessage = useCallback(
    async (text: string, label?: string) => {
      if (!text.trim() || isStreaming) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: text.trim(),
        ...(label ? { label } : {}),
        timestamp: Date.now(),
      };

      const assistantMsgId = `assistant-${Date.now()}`;
      const placeholderAssistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
        brief: true,
        question: text.trim(),
      };

      setMessages((prev) => [...prev, userMsg, placeholderAssistantMsg]);
      await streamAnswer(assistantMsgId, text.trim(), messages, true);
    },
    [isStreaming, messages, streamAnswer]
  );

  // «Ampliar» (#158): la misma pregunta, ahora completa, en el mismo globo.
  const handleExpandMessage = useCallback(
    async (id: string) => {
      if (isStreaming) return;
      const index = messages.findIndex((m) => m.id === id);
      const target = messages[index];
      if (!target?.question) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === id
            ? { ...m, content: '', citations: undefined, isStreaming: true, isError: false, brief: false }
            : m
        )
      );
      // Historial: lo que había antes de la pregunta original.
      const result = await streamAnswer(id, target.question, messages.slice(0, Math.max(0, index - 1)), false);
      // Si la ampliación falla, o se detiene antes de que llegue texto, vuelve la respuesta breve
      // con su «Ampliar» para reintentar (hallazgo de Codex).
      if (result.status === 'error' || (result.status === 'aborted' && !result.received)) {
        setMessages((prev) => prev.map((m) => (m.id === id ? { ...target, isStreaming: false } : m)));
      }
    },
    [isStreaming, messages, streamAnswer]
  );

  // Desde Planes o Insignias: manda la pregunta y vuelve al chat para ver la respuesta.
  const handleAskFromElsewhere = (prompt: string) => {
    goToTab('chat');
    handleSendMessage(prompt);
  };

  const handleStopStreaming = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsStreaming(false);
    }
  };

  // Map interaction handlers
  const handlePlaceClick = (place: Place) => {
    setSelectedPlace(place);
    if (!isMapOpen) {
      setIsMapOpen(true);
    }
  };

  const handleAskAboutPlace = (place: Place) => {
    const prompt =
      language === 'es'
        ? `Cuéntame sobre ${place.nameEs}: su historia documentada, su horario actual (${place.schedule}), costo de acceso (${place.fee}) y leyendas populares asociadas.`
        : `Tell me about ${place.name}: its documented history, current schedule (${place.schedule}), admission fee (${place.fee}), and cultural legends associated with it.`;
    handleSendMessage(prompt);
  };

  // «Ver en la ciudad» (#167): el plan del agente como plan en el mapa (#168).
  const handleShowAgentPlan = (plan: AgentPlan, params: PlanParams) => {
    setPlanBuilder(null);
    setMapPlan(agentMapPlan(plan, params));
    goToTab('3d');
  };

  // «Empezar» (#167): como «Salir» de la mascota, primero la hoja de privacidad de la ubicación (#97);
  // luego el paseo cuenta las paradas que se pueden visitar (los lugares, no los puestos) y se explora.
  const handleStartAgentPlan = (plan: AgentPlan) => {
    setPlanBuilder(null);
    privacy.gate('ubicacion', () => {
      startWalkNow(AGENT_WALK_ID, plan.stops.filter((s) => s.kind === 'place').map((s) => s.placeId));
      setMapPlan(null);
      setExploreRequest(true);
      goToTab('3d');
    });
  };

  // «Ver en mapa» desde un itinerario (#168): la ciudad 3D con ese recorrido numerado.
  const handleViewItineraryOnMap = ({ itineraryId, dayIndex }: { itineraryId: string; dayIndex: number }) => {
    const next = itineraryPlan(itineraryId, dayIndex);
    if (!next) return;
    setMapPlan(next);
    goToTab('3d');
  };

  // «Compartir» (#169): la hoja del sistema si existe; si no, la liga al portapapeles.
  const handleSharePlan = async () => {
    if (!mapPlan) return;
    const t = TRANSLATIONS[language];
    // La liga solo lleva lugares del catálogo: los puestos del agente se pierden al abrirla (#279).
    // Sin ningún lugar sería una liga rota; con puestos, se avisa que no van.
    const known = new Set(ZACATECAS_PLACES.map((p) => p.id));
    const placeIds = mapPlan.plan.placeIds.filter((id) => known.has(id));
    if (!placeIds.length) {
      setPlanFlash({ text: t.planShareNoPlaces, at: Date.now() });
      return;
    }
    const withoutStalls = placeIds.length < mapPlan.plan.placeIds.length;
    const url = planUrl(window.location.origin, { placeIds, params: mapPlan.params });
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t.planShareTitle, text: mapPlan.plan.title[language], url });
        if (withoutStalls) setPlanFlash({ text: t.planShareNoStalls, at: Date.now() });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setPlanFlash({ text: withoutStalls ? t.planLinkCopiedNoStalls : t.planLinkCopied, at: Date.now() });
    } catch {
      setPlanFlash({ text: t.planLinkCopyFailed, at: Date.now() });
    }
  };

  // Clear chat
  const handleClearChat = () => {
    const confirmText =
      language === 'es'
        ? '¿Deseas reiniciar la conversación?'
        : 'Do you want to reset the conversation?';
    if (window.confirm(confirmText)) {
      setMessages([]);
      localStorage.removeItem('zacatecas_chat_history_v1');
    }
  };

  // Export chat transcript
  const handleExportChat = () => {
    if (messages.length === 0) return;
    const lines = messages.map((m) => {
      const role = m.role === 'user' ? 'USUARIO' : 'ASISTENTE ZACATECAS';
      const time = new Date(m.timestamp).toLocaleString();
      return `[${time}] ${role}:\n${m.content}\n----------------------------------------\n`;
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Zacatecas_Deslumbrante_Transcript_${new Date().toISOString().split('T')[0]}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleLanguage = () => setLanguage((prev) => (prev === 'es' ? 'en' : 'es'));

  return (
    <div className="h-dvh w-full overflow-hidden bg-papel text-carbon font-sans">
      {tab === '3d' ? (
        // La vista 3D se encaja arriba de la barra inferior: su raíz mide h-dvh y aquí se ajusta al hueco.
        <div className="relative w-full overflow-hidden h-[calc(100dvh-var(--tabbar-h))] [&>div]:!h-full">
          <Suspense fallback={<div className="h-full w-full bg-stone-900" aria-busy="true" />}>
            <Map3DView
              language={language}
              onToggleLanguage={toggleLanguage}
              onOpenAccount={() => setIsAccountOpen(true)}
              onBuildPlan={(start, wanted) => setPlanBuilder({ start, wanted })}
              exploreRequest={exploreRequest}
              onExploreHandled={() => setExploreRequest(false)}
              plan={mapPlan?.plan ?? null}
              onExitPlan={() => (mapPlan?.itineraryId !== undefined ? goToTab('plans') : setMapPlan(null))}
              onSharePlan={canShare && mapPlan ? () => void handleSharePlan() : undefined}
              flash={planFlash}
              resumePlan={lastPlan && !mapPlan ? { id: lastPlan.updatedAt, title: lastPlan.title } : null}
              onResumePlan={() => lastPlan && setMapPlan(fromLastPlan(lastPlan))}
              covered={showOnboarding}
            />
          </Suspense>
        </div>
      ) : (
        <div className="h-full flex flex-col" style={{ paddingBottom: 'var(--tabbar-h)' }}>
          {tab === 'chat' && (
            <>
              <AppHeader
                language={language}
                title={TRANSLATIONS[language].chatHeaderTitle}
                subtitle={TRANSLATIONS[language].chatHeaderSubtitle}
                season={season ? { name: season.name[language], accent: season.accent } : undefined}
                onToggleLanguage={toggleLanguage}
                isMapOpen={isMapOpen}
                onToggleMap={() => setIsMapOpen((prev) => !prev)}
                trailing={<AccountAvatarButton language={language} onClick={() => setIsAccountOpen(true)} />}
              />
              <div className="flex-1 min-h-0 flex overflow-hidden relative">
                <ChatContainer
                  language={language}
                  messages={messages}
                  onSendMessage={handleSendMessage}
                  onStopStreaming={handleStopStreaming}
                  isStreaming={isStreaming}
                  onPlaceClick={handlePlaceClick}
                  onSelectPrompt={(prompt) => handleSendMessage(prompt)}
                  onExpandMessage={handleExpandMessage}
                  knowledgeBase={knowledgeBase}
                  onOpen3d={() => goToTab('3d')}
                />
                <GoogleMapsPanel
                  isOpen={isMapOpen}
                  onClose={() => setIsMapOpen(false)}
                  language={language}
                  selectedPlace={selectedPlace}
                  highlightedPlaceIds={highlightedPlaceIds}
                  onPlaceSelect={setSelectedPlace}
                  onAskAboutPlace={handleAskAboutPlace}
                  splitRatio={mapSplitRatio}
                  onToggleSplitRatio={() =>
                    setMapSplitRatio((prev) => (prev === '50-50' ? 'full' : '50-50'))
                  }
                />
              </div>
            </>
          )}

          {tab === 'pet' && (
            <div className="flex-1 min-h-0">
              <PetScreen language={language} onGoExplore={() => goToTab('3d')} />
            </div>
          )}

          {tab === 'badges' && (
            <div className="flex-1 min-h-0">
              <BadgesScreen language={language} onGoExplore={() => goToTab('3d')} />
            </div>
          )}

          {tab === 'plans' && (
            <div className="flex-1 min-h-0">
              <PlansScreen
                onBuildPlan={() => setPlanBuilder({ start: null })}
                language={language}
                knowledgeBase={knowledgeBase}
                onOpenItinerary={(id) => {
                  setInitialItineraryId(id);
                  setInitialDayIndex(0);
                  setIsItineraryModalOpen(true);
                }}
                onAskTheme={handleAskFromElsewhere}
                onOpenKnowledgeModal={() => setIsKnowledgeModalOpen(true)}
                onClearChat={handleClearChat}
                onExportChat={handleExportChat}
                hasMessages={messages.length > 0}
              />
            </div>
          )}

          {tab === 'team' && (
            <div className="flex-1 min-h-0">
              <TeamScreen language={language} />
            </div>
          )}
        </div>
      )}

      <BottomTabBar language={language} active={tab} onSelect={goToTab} />

      {showOnboarding && (
        <Onboarding language={language} onToggleLanguage={toggleLanguage} onDone={() => setShowOnboarding(false)} />
      )}

      {/* Modals */}
      <AccountSheet open={isAccountOpen} onClose={closeAccount} language={language} />
      <PlanBuilderSheet
        open={planBuilder !== null}
        onClose={() => setPlanBuilder(null)}
        language={language}
        start={planBuilder?.start ?? null}
        wanted={planBuilder?.wanted ?? null}
        onShowOnMap={handleShowAgentPlan}
        onStart={handleStartAgentPlan}
      />
      {privacy.sheet}
      <KnowledgeBaseModal
        isOpen={isKnowledgeModalOpen}
        onClose={() => setIsKnowledgeModalOpen(false)}
        language={language}
        knowledgeBase={knowledgeBase}
        onToggleUrl={handleToggleUrl}
        onAddCustomUrl={handleAddCustomUrl}
        onResetDefault={handleResetKnowledgeBase}
      />

      <ItineraryModal
        isOpen={isItineraryModalOpen}
        onClose={() => setIsItineraryModalOpen(false)}
        language={language}
        initialItineraryId={initialItineraryId}
        initialDayIndex={initialDayIndex}
        onSelectItineraryPrompt={handleAskFromElsewhere}
        onViewOnMap={handleViewItineraryOnMap}
      />
    </div>
  );
}
