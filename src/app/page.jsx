"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { 
  Copy, Check, MessageSquare, Building2, ExternalLink, 
  Loader2, Hotel, LogOut, BedDouble, Baby, User, Phone, FileText,
  Users, Plus, Trash2, CopyPlus, RotateCcw, AlertCircle, HelpCircle,
  Send, Calendar as CalendarIcon, ChevronLeft, ChevronRight, X, MapPin,
  Tag, UserPlus, Eye, EyeOff, Ban, CheckCircle2, Pencil, Sparkles, Percent, Bus
} from "lucide-react";
import Link from "next/link";
import { db } from "../lib/firebase";
import { 
  collection, addDoc, getDocs, query, where, serverTimestamp, 
  doc, getDoc, updateDoc, deleteDoc 
} from "firebase/firestore";
import { calcularTarifasEstadia } from "../lib/calculadoraTarifas";

const REGIMES_OPCOES = [
  { id: "sem_refeicao", label: "Sem refeições" },
  { id: "cafe", label: "Café da Manhã" },
  { id: "cafe_almoco", label: "Café + Almoço" },
  { id: "cafe_jantar", label: "Café + Jantar" },
  { id: "pensao_completa", label: "Pensão Completa" },
  { id: "all_inclusive", label: "All Inclusive" },
];

const OCUPACOES_EXCURSAO = [
  { id: "single", label: "Single" },
  { id: "duplo", label: "Duplo" },
  { id: "triplo", label: "Triplo" },
  { id: "quadruplo", label: "Quádruplo" },
  { id: "quintuplo", label: "Quíntuplo" },
  { id: "sextuplo", label: "Sêxtuplo" },
];

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const formatarTituloOrtografico = (texto) => {
  if (!texto) return "Parques que inclui no pacote";
  const limpo = texto.trim();
  if (limpo.length === 0) return "Parques que inclui no pacote";
  return limpo.charAt(0).toUpperCase() + limpo.slice(1).toLowerCase();
};

const obterDataHojeLocal = () => {
  const d = new Date();
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
};

const somarDias = (dataStr, dias) => {
  if (!dataStr) return "";
  const [ano, mes, dia] = dataStr.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia);
  data.setDate(data.getDate() + dias);
  const a = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, "0");
  const d = String(data.getDate()).padStart(2, "0");
  return `${a}-${m}-${d}`;
};

const formatarDataExibicao = (dataStr) => {
  if (!dataStr) return "--/--/----";
  const [ano, mes, dia] = dataStr.split("-");
  return `${dia}/${mes}/${ano}`;
};

const gerarSlug = (texto) => {
  if (!texto) return "hotel";
  return texto
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
};

const extrairLinhasPagamentoHotel = (hotel) => {
  if (!hotel) return "";
  const partes = [];
  if (hotel.pagamentoCartao?.trim()) partes.push(`• ${hotel.pagamentoCartao.trim()}`);
  if (hotel.pagamentoPix?.trim()) partes.push(`• ${hotel.pagamentoPix.trim()}`);
  if (hotel.pagamentoBoleto?.trim()) partes.push(`• ${hotel.pagamentoBoleto.trim()}`);

  if (partes.length > 0) return partes.join("\n");

  if (hotel.formaPagamento && hotel.formaPagamento.trim() !== "") {
    return hotel.formaPagamento
      .split("|")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => (item.startsWith("•") ? item : `• ${item}`))
      .join("\n");
  }
  return "";
};

const criarItemHotelVazio = (idSeed = Date.now()) => ({
  uid: idSeed,
  hotel: null,
  aptoSelecionado: "",
  regimesValores: {},
  excursaoAptosSelecionados: [],
  excursaoValores: {},
  parquesMarcados: [],
  tarifas: [],
  regrasCriancas: {},
  alertaTarifario: "",
});

function DateRangePickerModerno({ checkin, checkout, onSelectCheckin, onSelectCheckout, dataMinima }) {
  const [aberto, setAberto] = useState(false);
  const [campoAtivo, setCampoAtivo] = useState("checkin");
  const containerRef = useRef(null);

  const hoje = dataMinima || obterDataHojeLocal();
  const [anoHoje, mesHoje] = hoje.split("-").map(Number);

  const [anoVisivel, setAnoVisivel] = useState(anoHoje);
  const [mesVisivel, setMesVisivel] = useState(mesHoje - 1);

  useEffect(() => {
    function handleClickFora(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setAberto(false);
      }
    }
    if (aberto) {
      document.addEventListener("mousedown", handleClickFora);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickFora);
    };
  }, [aberto]);

  const abrirParaCampo = (campo) => {
    setCampoAtivo(campo);
    const dataRef = campo === "checkin" ? (checkin || hoje) : (checkout || somarDias(checkin || hoje, 1));
    const [ano, mes] = dataRef.split("-").map(Number);
    setAnoVisivel(ano);
    setMesVisivel(mes - 1);
    setAberto(true);
  };

  const irMesAnterior = () => {
    if (mesVisivel === 0) {
      setMesVisivel(11);
      setAnoVisivel((a) => a - 1);
    } else {
      setMesVisivel((m) => m - 1);
    }
  };

  const irProximoMes = () => {
    if (mesVisivel === 11) {
      setMesVisivel(0);
      setAnoVisivel((a) => a + 1);
    } else {
      setMesVisivel((m) => m + 1);
    }
  };

  const limparParaHoje = () => {
    setAnoVisivel(anoHoje);
    setMesVisivel(mesHoje - 1);
    onSelectCheckin(hoje);
    onSelectCheckout(somarDias(hoje, 1));
    setAberto(false);
  };

  const primeiroDiaSemana = new Date(anoVisivel, mesVisivel, 1).getDay();
  const totalDiasMes = new Date(anoVisivel, mesVisivel + 1, 0).getDate();

  const handleCliqueDia = (dia) => {
    const mesFormatado = String(mesVisivel + 1).padStart(2, "0");
    const diaFormatado = String(dia).padStart(2, "0");
    const dataClicada = `${anoVisivel}-${mesFormatado}-${diaFormatado}`;

    if (campoAtivo === "checkin") {
      onSelectCheckin(dataClicada);
      onSelectCheckout(somarDias(dataClicada, 1));
      setAberto(false);
    } else {
      onSelectCheckout(dataClicada);
      setAberto(false);
    }
  };

  const dataMinimaPermitida = campoAtivo === "checkin" ? hoje : somarDias(checkin || hoje, 1);

  return (
    <div className="relative" ref={containerRef}>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => abrirParaCampo("checkin")}
          className={`text-left p-3 rounded-xl border transition flex items-center gap-3 ${
            aberto && campoAtivo === "checkin"
              ? "bg-white border-brand-900 ring-2 ring-brand-900/20 shadow-sm"
              : "bg-slate-50 border-slate-300 hover:bg-slate-100"
          }`}
        >
          <div className="p-2 bg-emerald-100 text-emerald-900 rounded-lg shrink-0">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div className="truncate">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">Check-in</span>
            <span className="text-xs md:text-sm font-bold text-slate-900">
              {formatarDataExibicao(checkin)}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => abrirParaCampo("checkout")}
          className={`text-left p-3 rounded-xl border transition flex items-center gap-3 ${
            aberto && campoAtivo === "checkout"
              ? "bg-white border-brand-900 ring-2 ring-brand-900/20 shadow-sm"
              : "bg-slate-50 border-slate-300 hover:bg-slate-100"
          }`}
        >
          <div className="p-2 bg-emerald-100 text-emerald-900 rounded-lg shrink-0">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div className="truncate">
            <span className="text-[10px] uppercase font-bold text-slate-500 block">Check-out</span>
            <span className="text-xs md:text-sm font-bold text-slate-900">
              {formatarDataExibicao(checkout)}
            </span>
          </div>
        </button>
      </div>

      {aberto && (
        <div className="absolute top-full left-0 right-0 sm:right-auto sm:w-[360px] mt-2 bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between mb-3 px-1">
            <button
              type="button"
              onClick={irMesAnterior}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition"
              title="Mês anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h4 className="font-extrabold text-sm text-slate-800">
              {MESES[mesVisivel]} {anoVisivel}
            </h4>
            <button
              type="button"
              onClick={irProximoMes}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 transition"
              title="Próximo mês"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-2">
            {DIAS_SEMANA.map((diaSem) => (
              <span key={diaSem} className="text-[11px] font-bold text-slate-400">
                {diaSem}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: primeiroDiaSemana }).map((_, idx) => (
              <div key={`vazio-${idx}`} className="h-9 w-9" />
            ))}

            {Array.from({ length: totalDiasMes }).map((_, idx) => {
              const diaNum = idx + 1;
              const mesFormatado = String(mesVisivel + 1).padStart(2, "0");
              const diaFormatado = String(diaNum).padStart(2, "0");
              const dataAtualStr = `${anoVisivel}-${mesFormatado}-${diaFormatado}`;

              const desabilitado = dataAtualStr < dataMinimaPermitida;
              const isInicio = checkin === dataAtualStr;
              const isFim = checkout === dataAtualStr;
              const noIntervalo = checkin && checkout && dataAtualStr > checkin && dataAtualStr < checkout;

              let classeEstilo = "text-slate-800 hover:bg-slate-100";
              if (desabilitado) {
                classeEstilo = "text-slate-300 cursor-not-allowed";
              } else if (isInicio || isFim) {
                classeEstilo = "bg-brand-900 text-white font-black shadow-md rounded-full";
              } else if (noIntervalo) {
                classeEstilo = "bg-emerald-50 text-brand-950 font-bold rounded-none";
              }

              return (
                <button
                  key={dataAtualStr}
                  type="button"
                  disabled={desabilitado}
                  onClick={() => handleCliqueDia(diaNum)}
                  className={`h-9 w-9 mx-auto flex items-center justify-center text-xs font-semibold rounded-lg transition ${classeEstilo}`}
                >
                  {diaNum}
                </button>
              );
            })}
          </div>

          <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-[11px] text-slate-600 font-semibold">
              {campoAtivo === "checkin" ? "Escolha a data de Check-in" : "Escolha a data de Check-out"}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={limparParaHoje}
                className="text-slate-500 hover:text-brand-900 font-bold text-[11px] px-2 py-1 rounded transition"
              >
                Voltar p/ Hoje
              </button>
              <button
                type="button"
                onClick={() => setAberto(false)}
                className="bg-brand-900 hover:bg-brand-950 text-white font-bold text-[11px] px-3 py-1 rounded-lg transition shadow-sm"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function GeradorOrcamentoConteudo() {
  const searchParams = useSearchParams();
  const hojeStr = obterDataHojeLocal();

  const tipoParam = searchParams.get("tipoOrcamento");
  const [abaAtiva, setAbaAtiva] = useState(
    tipoParam === "grupos"
      ? "grupos"
      : tipoParam === "excursoes"
      ? "excursoes"
      : tipoParam === "especial"
      ? "especial"
      : "individual"
  );

  const [agencia, setAgencia] = useState(null);
  const [hoteis, setHoteis] = useState([]);
  
  const [cidadeSelecionada, setCidadeSelecionada] = useState("todas");

  // Lista de hotéis cotados (1 por padrão; 2+ quando usar Multi-Hotel em Individual/Excursões)
  const [hoteisCotacao, setHoteisCotacao] = useState([criarItemHotelVazio(1)]);

  const [clienteNome, setClienteNome] = useState(
    (searchParams.get("clienteNome") || "").toUpperCase()
  );
  const [clienteWhatsapp, setClienteWhatsapp] = useState(
    (searchParams.get("clienteWhatsapp") || "").replace(/\D/g, "")
  );

  const [checkin, setCheckin] = useState(hojeStr);
  const [checkout, setCheckout] = useState(somarDias(hojeStr, 1));

  // Hóspedes (Individual / Especial)
  const [adultos, setAdultos] = useState(searchParams.get("adultos") || "");
  const [criancas, setCriancas] = useState(searchParams.get("criancas") || "");
  const [idadesCriancas, setIdadesCriancas] = useState(searchParams.get("idadesCriancas") || "");

  // Regime único da aba Excursões
  const [excursaoRegime, setExcursaoRegime] = useState("");

  // Configuração Especial (Lucro e Parcelas por Regime)
  const [especialLucrosPorRegime, setEspecialLucrosPorRegime] = useState({});
  const [especialParcelasPorRegime, setEspecialParcelasPorRegime] = useState({});

  // Mark-up e Desconto (Individual / Excursões / Especial)
  const [markupPercentual, setMarkupPercentual] = useState("");
  const [descontoPercentual, setDescontoPercentual] = useState("");

  // Mark-up e Desconto ISOLADOS da aba Grupos
  const [grupoMarkupPercentual, setGrupoMarkupPercentual] = useState("");
  const [grupoDescontoPercentual, setGrupoDescontoPercentual] = useState("");

  const [apartamentosGrupo, setApartamentosGrupo] = useState([
    {
      id: 1,
      adultos: "",
      criancas: "",
      idadesCriancas: "",
      acomodacao: "",
      valores: {},
    },
  ]);

  const [formaPagamento, setFormaPagamento] = useState("");
  const [informacoesImportantes, setInformacoesImportantes] = useState("");
  const [aptosRestantes, setAptosRestantes] = useState("");

  const [copiado, setCopiado] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [enviandoZap, setEnviandoZap] = useState(false);
  const [linksGeradosLista, setLinksGeradosLista] = useState([]);
  const [idOrcamentoAtual, setIdOrcamentoAtual] = useState("");

  const [modalConfig, setModalConfig] = useState({
    aberto: false,
    tipo: "confirm",
    titulo: "",
    mensagem: "",
    onConfirm: null,
  });

  const [modalEquipeAberto, setModalEquipeAberto] = useState(false);
  const [usuariosEquipe, setUsuariosEquipe] = useState([]);
  const [carregandoEquipe, setCarregandoEquipe] = useState(false);
  const [mostrarSenhasEquipe, setMostrarSenhasEquipe] = useState({});
  const [salvandoUsuario, setSalvandoUsuario] = useState(false);
  const [erroUsuario, setErroUsuario] = useState("");
  const [usuarioEditandoId, setUsuarioEditandoId] = useState(null);
  const [novoUsuario, setNovoUsuario] = useState({
    nome: "",
    login: "",
    senha: "",
    whatsapp: "",
    permissao: "usuario",
  });

  // Atalhos para o hotel principal (índice 0)
  const itemPrincipal = hoteisCotacao[0] || criarItemHotelVazio(1);
  const hotelSelecionado = itemPrincipal.hotel;
  const permiteMultiHotel = abaAtiva === "individual" || abaAtiva === "excursoes";
  const itensAtivos = permiteMultiHotel ? hoteisCotacao : [itemPrincipal];
  const isMultiHotelAtivo = permiteMultiHotel && itensAtivos.length > 1;

  const abrirAlerta = (titulo, mensagem) => {
    setModalConfig({
      aberto: true,
      tipo: "alert",
      titulo,
      mensagem,
      onConfirm: null,
    });
  };

  const abrirConfirmacao = (titulo, mensagem, onConfirm) => {
    setModalConfig({
      aberto: true,
      tipo: "confirm",
      titulo,
      mensagem,
      onConfirm,
    });
  };

  const fecharModal = () => {
    setModalConfig((prev) => ({ ...prev, aberto: false }));
  };

  useEffect(() => {
    const dadosSalvos = localStorage.getItem("fast_agencia");
    if (!dadosSalvos) {
      window.location.href = "/login";
      return;
    }
    const ag = JSON.parse(dadosSalvos);
    setAgencia(ag);
    carregarHoteisDaAgencia(ag.id);
  }, []);

  const agencyIdSafe = (id) => id || "";

  const carregarHoteisDaAgencia = async (agenciaId) => {
    try {
      const q = query(collection(db, "hoteis"), where("agenciaId", "==", agencyIdSafe(agenciaId)));
      const snap = await getDocs(q);
      const lista = [];
      snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));

      if (lista.length > 0) {
        setHoteis(lista);

        if (lista.length === 1) {
          const unicoHotel = lista[0];
          if (unicoHotel.cidade) {
            setCidadeSelecionada(unicoHotel.cidade);
          }
          selecionarHotelNoIndice(0, unicoHotel);
          return;
        }

        const hotelNomeUrl = searchParams.get("hotelNome");
        const hotelEncontrado = hotelNomeUrl ? lista.find((h) => h.nome === hotelNomeUrl) : null;
        if (hotelEncontrado) {
          if (hotelEncontrado.cidade) {
            setCidadeSelecionada(hotelEncontrado.cidade);
          }
          selecionarHotelNoIndice(0, hotelEncontrado);
        }
      }
    } catch (err) {
      console.error("Erro ao carregar hotéis:", err);
    }
  };

  const carregarDadosTarifarioParaIndice = async (idx, hotelId) => {
    if (!hotelId) return;
    try {
      const colTarifas = collection(db, "hoteis", hotelId, "tarifas");
      const snapTarifas = await getDocs(colTarifas);
      const lista = [];
      snapTarifas.forEach((d) => lista.push({ id: d.id, ...d.data() }));

      const docRegrasRef = doc(db, "hoteis", hotelId, "configuracoes", "regras_criancas");
      const snapRegras = await getDoc(docRegrasRef);
      const regras = snapRegras.exists() ? snapRegras.data() : {};

      setHoteisCotacao((prev) =>
        prev.map((item, i) =>
          i === idx && item.hotel?.id === hotelId
            ? { ...item, tarifas: lista, regrasCriancas: regras }
            : item
        )
      );
    } catch (err) {
      console.error("Erro ao carregar dados tarifários:", err);
    }
  };

  const selecionarHotelNoIndice = (idx, hotel) => {
    if (!hotel) {
      setHoteisCotacao((prev) =>
        prev.map((item, i) => (i === idx ? criarItemHotelVazio(item.uid) : item))
      );
      return;
    }

    const semAptosCadastrados = !hotel.tiposApto || hotel.tiposApto.length === 0;

    setHoteisCotacao((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              hotel,
              parquesMarcados: hotel.parquesDisponiveis || [],
              aptoSelecionado: "",
              regimesValores: {},
              excursaoValores: {},
              excursaoAptosSelecionados: semAptosCadastrados ? ["Apartamento Padrão"] : [],
              tarifas: [],
              regrasCriancas: {},
              alertaTarifario: "",
            }
          : item
      )
    );

    carregarDadosTarifarioParaIndice(idx, hotel.id);

    const pagHotel = extrairLinhasPagamentoHotel(hotel);
    if (idx === 0 || !formaPagamento.trim()) {
      setFormaPagamento(pagHotel);
    }
  };

  const adicionarHotelComparativo = () => {
    setHoteisCotacao((prev) => [...prev, criarItemHotelVazio(Date.now())]);
  };

  const removerHotelComparativo = (idx) => {
    if (hoteisCotacao.length <= 1) return;
    setHoteisCotacao((prev) => prev.filter((_, i) => i !== idx));
  };

  // Troca de aba mantendo APENAS Nome e WhatsApp do cliente e limpando os demais campos
  const mudarAba = (novaAba) => {
    if (novaAba === abaAtiva) return;

    setAbaAtiva(novaAba);
    setExcursaoRegime("");
    setCheckin(hojeStr);
    setCheckout(somarDias(hojeStr, 1));
    setAdultos("");
    setCriancas("");
    setIdadesCriancas("");
    setEspecialLucrosPorRegime({});
    setEspecialParcelasPorRegime({});
    setMarkupPercentual("");
    setDescontoPercentual("");
    setGrupoMarkupPercentual("");
    setGrupoDescontoPercentual("");
    setApartamentosGrupo([
      {
        id: Date.now(),
        adultos: "",
        criancas: "",
        idadesCriancas: "",
        acomodacao: "",
        valores: {},
      },
    ]);
    setFormaPagamento("");
    setInformacoesImportantes("");
    setAptosRestantes("");
    setLinksGeradosLista([]);
    setIdOrcamentoAtual("");

    if (hoteis.length === 1) {
      const unicoHotel = hoteis[0];
      if (unicoHotel.cidade) setCidadeSelecionada(unicoHotel.cidade);
      setHoteisCotacao([criarItemHotelVazio(Date.now())]);
      setTimeout(() => selecionarHotelNoIndice(0, unicoHotel), 0);
    } else {
      setCidadeSelecionada("todas");
      setHoteisCotacao([criarItemHotelVazio(Date.now())]);
    }
  };

  // Recalcula tarifas automaticamente para todos os hotéis ativos quando datas/hóspedes/aptos mudam
  const gatilhoTarifas = hoteisCotacao
    .map((it) => `${it.hotel?.id || ""}:${it.aptoSelecionado}:${it.tarifas.length}`)
    .join("|");

  useEffect(() => {
    if (abaAtiva !== "individual" && abaAtiva !== "especial") {
      setHoteisCotacao((prev) =>
        prev.some((it) => it.alertaTarifario)
          ? prev.map((it) => ({ ...it, alertaTarifario: "" }))
          : prev
      );
      return;
    }

    const numCr = parseInt(criancas, 10) || 0;
    const matches = numCr > 0 ? idadesCriancas.match(/\d+/g) : null;

    setHoteisCotacao((prev) => {
      let houveMudanca = false;
      const proximos = prev.map((item) => {
        if (!item.hotel || !item.tarifas || item.tarifas.length === 0) {
          if (item.alertaTarifario) {
            houveMudanca = true;
            return { ...item, alertaTarifario: "" };
          }
          return item;
        }

        const temAptos = Boolean(item.hotel.tiposApto && item.hotel.tiposApto.length > 0);
        const aptoOk = !temAptos || Boolean(item.aptoSelecionado);

        const arrayIdades = [];
        if (numCr > 0) {
          if (matches && matches.length > 0) {
            matches.forEach((m) => arrayIdades.push(parseInt(m, 10)));
          }
          const idadePadrao = Number(item.regrasCriancas?.idadeMaximaCortesia ?? 12);
          while (arrayIdades.length < numCr) {
            arrayIdades.push(idadePadrao);
          }
        }

        const resultado = calcularTarifasEstadia({
          checkin,
          checkout,
          qtdAdultos: parseInt(adultos, 10) || 2,
          qtdCriancas: numCr,
          idadesCriancas: arrayIdades,
          tarifasHotel: item.tarifas,
          regrasCriancas: item.regrasCriancas,
          acomodacaoEscolhida: item.aptoSelecionado || null,
          desconto: { tipo: "porcentagem", valor: 0 },
        });

        if (resultado.sucesso) {
          const novosValores = aptoOk && resultado.valoresPorRegime ? resultado.valoresPorRegime : item.regimesValores;
          if (
            item.alertaTarifario !== "" ||
            JSON.stringify(novosValores) !== JSON.stringify(item.regimesValores)
          ) {
            houveMudanca = true;
            return { ...item, alertaTarifario: "", regimesValores: novosValores };
          }
        } else {
          const msgErro = resultado.mensagem || "";
          if (item.alertaTarifario !== msgErro || Object.keys(item.regimesValores || {}).length > 0) {
            houveMudanca = true;
            return { ...item, alertaTarifario: msgErro, regimesValores: {} };
          }
        }

        return item;
      });

      return houveMudanca ? proximos : prev;
    });
  }, [checkin, checkout, adultos, criancas, idadesCriancas, abaAtiva, gatilhoTarifas]);

  // Gestão de Equipa
  const carregarEquipe = async () => {
    if (!agencia?.id) return;
    setCarregandoEquipe(true);
    try {
      const colRef = collection(db, "agencias", agencia.id, "usuarios");
      const snap = await getDocs(colRef);
      const lista = [];
      snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
      setUsuariosEquipe(lista);
    } catch (err) {
      console.error("Erro ao buscar utilizadores:", err);
    } finally {
      setCarregandoEquipe(false);
    }
  };

  const abrirModalEquipe = () => {
    setModalEquipeAberto(true);
    carregarEquipe();
  };

  const alternarMostrarSenhaEquipe = (id) => {
    setMostrarSenhasEquipe((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const iniciarEdicaoUsuario = (u) => {
    setUsuarioEditandoId(u.id);
    setNovoUsuario({
      nome: u.nome || "",
      login: u.login || "",
      senha: u.senha || "",
      whatsapp: (u.whatsapp || "").replace(/\D/g, ""),
      permissao: u.permissao || "usuario",
    });
  };

  const cancelarEdicaoUsuario = () => {
    setUsuarioEditandoId(null);
    setNovoUsuario({
      nome: "",
      login: "",
      senha: "",
      whatsapp: "",
      permissao: "usuario",
    });
  };

  const excluirUsuarioEquipe = (userId, nomeUser) => {
    abrirConfirmacao(
      "Excluir Colaborador",
      `Deseja realmente remover o colaborador "${nomeUser}"? Esta ação não poderá ser desfeita.`,
      async () => {
        try {
          await deleteDoc(doc(db, "agencias", agencia.id, "usuarios", userId));
          setUsuariosEquipe((prev) => prev.filter((u) => u.id !== userId));
          abrirAlerta("Sucesso", "Colaborador excluído com sucesso.");
        } catch (err) {
          console.error(err);
          abrirAlerta("Erro", "Não foi possível excluir o colaborador.");
        }
      }
    );
  };

  const handleCriarUsuario = async (e) => {
    e.preventDefault();
    setErroUsuario("");

    if (!novoUsuario.nome.trim() || !novoUsuario.login.trim() || !novoUsuario.senha.trim()) {
      setErroUsuario("Preencha todos os campos obrigatórios.");
      return;
    }

    const loginNormalizado = novoUsuario.login.trim().toLowerCase();
    const whatsappLimpo = (novoUsuario.whatsapp || "").replace(/\D/g, "");

    if (agencia?.usuario && agencia.usuario.toLowerCase() === loginNormalizado) {
      setErroUsuario("Este login já é utilizado pela agência principal.");
      return;
    }

    const jaExiste = usuariosEquipe.some(
      (u) => u.login.toLowerCase() === loginNormalizado && u.id !== usuarioEditandoId
    );
    if (jaExiste) {
      setErroUsuario("Já existe um utilizador com este login.");
      return;
    }

    setSalvandoUsuario(true);
    try {
      if (usuarioEditandoId) {
        const docRef = doc(db, "agencias", agencia.id, "usuarios", usuarioEditandoId);
        await updateDoc(docRef, {
          nome: novoUsuario.nome.trim(),
          login: loginNormalizado,
          senha: novoUsuario.senha.trim(),
          whatsapp: whatsappLimpo,
          permissao: novoUsuario.permissao || "usuario",
          atualizadoEm: serverTimestamp(),
        });
        setUsuarioEditandoId(null);
      } else {
        const colRef = collection(db, "agencias", agencia.id, "usuarios");
        await addDoc(colRef, {
          nome: novoUsuario.nome.trim(),
          login: loginNormalizado,
          senha: novoUsuario.senha.trim(),
          whatsapp: whatsappLimpo,
          permissao: novoUsuario.permissao || "usuario",
          status: "ativo",
          criadoEm: serverTimestamp(),
        });
      }

      setNovoUsuario({
        nome: "",
        login: "",
        senha: "",
        whatsapp: "",
        permissao: "usuario",
      });

      await carregarEquipe();
    } catch (err) {
      console.error(err);
      setErroUsuario("Não foi possível salvar o colaborador.");
    } finally {
      setSalvandoUsuario(false);
    }
  };

  const alternarStatusUsuario = async (userId, statusAtual) => {
    if (!agencia?.id) return;
    const novoStatus = statusAtual === "ativo" ? "bloqueado" : "ativo";
    try {
      const docRef = doc(db, "agencias", agencia.id, "usuarios", userId);
      await updateDoc(docRef, { status: novoStatus });
      setUsuariosEquipe((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, status: novoStatus } : u))
      );
    } catch (err) {
      console.error("Erro ao atualizar status:", err);
      abrirAlerta("Erro", "Não foi possível atualizar o status do utilizador.");
    }
  };

  const cidadesDisponiveis = Array.from(
    new Set(hoteis.map((h) => h.cidade || "Caldas Novas").filter(Boolean))
  );

  const hoteisFiltradosPorCidade = hoteis.filter((h) => {
    if (cidadeSelecionada === "todas") return true;
    const cid = h.cidade || "Caldas Novas";
    return cid.toLowerCase() === cidadeSelecionada.toLowerCase();
  });

  const handleCidadeChange = (e) => {
    const novaCidade = e.target.value;
    setCidadeSelecionada(novaCidade);

    if (novaCidade !== "todas") {
      setHoteisCotacao((prev) =>
        prev.map((item) => {
          if (!item.hotel) return item;
          const cidHotel = item.hotel.cidade || "Caldas Novas";
          return cidHotel.toLowerCase() !== novaCidade.toLowerCase()
            ? criarItemHotelVazio(item.uid)
            : item;
        })
      );
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("fast_agencia");
    document.cookie = "fast_agencia_auth=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
    window.location.href = "/login";
  };

  const toggleParqueNoIndice = (idx, parque) => {
    setHoteisCotacao((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const existe = item.parquesMarcados.includes(parque);
        return {
          ...item,
          parquesMarcados: existe
            ? item.parquesMarcados.filter((p) => p !== parque)
            : [...item.parquesMarcados, parque],
        };
      })
    );
  };

  const selecionarAptoNoIndice = (idx, nomeApto) => {
    setHoteisCotacao((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, aptoSelecionado: nomeApto } : item))
    );
  };

  const toggleAptoExcursaoNoIndice = (idx, nomeApto) => {
    setHoteisCotacao((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const existe = item.excursaoAptosSelecionados.includes(nomeApto);
        return {
          ...item,
          excursaoAptosSelecionados: existe
            ? item.excursaoAptosSelecionados.filter((a) => a !== nomeApto)
            : [...item.excursaoAptosSelecionados, nomeApto],
        };
      })
    );
  };

  const formatarMoeda = (valorDigitado) => {
    const apenasNumeros = String(valorDigitado || "").replace(/\D/g, "");
    if (!apenasNumeros || parseInt(apenasNumeros, 10) === 0) return "";

    const valorFloat = parseFloat(apenasNumeros) / 100;
    return valorFloat.toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  const handleValorChangeNoIndice = (idx, regimeId, valor) => {
    const formatado = formatarMoeda(valor);
    setHoteisCotacao((prev) =>
      prev.map((item, i) =>
        i === idx
          ? { ...item, regimesValores: { ...item.regimesValores, [regimeId]: formatado } }
          : item
      )
    );
  };

  const handleValorExcursaoChangeNoIndice = (idx, nomeApto, ocupacaoId, valor) => {
    const formatado = formatarMoeda(valor);
    setHoteisCotacao((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              excursaoValores: {
                ...item.excursaoValores,
                [nomeApto]: {
                  ...(item.excursaoValores[nomeApto] || {}),
                  [ocupacaoId]: formatado,
                },
              },
            }
          : item
      )
    );
  };

  const handleLucroRegimeChange = (regimeId, valor) => {
    const formatado = formatarMoeda(valor);
    setEspecialLucrosPorRegime((prev) => ({ ...prev, [regimeId]: formatado }));
  };

  const handleParcelasRegimeChange = (regimeId, valor) => {
    setEspecialParcelasPorRegime((prev) => ({ ...prev, [regimeId]: valor }));
  };

  // Cálculo padrão (Individual / Excursões / Especial)
  const obterDetalhamentoRegime = (valorOriginalStr, considerarMarkup = false) => {
    if (!valorOriginalStr || valorOriginalStr.trim() === "" || valorOriginalStr === "0,00") {
      return null;
    }

    const valorLimpo = String(valorOriginalStr).replace(/\./g, "").replace(",", ".");
    const valorBase = parseFloat(valorLimpo);
    if (isNaN(valorBase) || valorBase <= 0) return null;

    let valorAtual = valorBase;
    let valorLucro = 0;
    let valorDesconto = 0;

    if (considerarMarkup) {
      const markupPerc = Math.min(Math.max(parseInt(markupPercentual, 10) || 0, 0), 99);
      if (markupPerc > 0) {
        const comMarkup = valorBase / (1 - markupPerc / 100);
        valorLucro = comMarkup - valorBase;
        valorAtual = comMarkup;
      }
    }

    const taxaPerc = Math.min(Math.max(parseInt(descontoPercentual, 10) || 0, 0), 100);
    if (taxaPerc > 0) {
      const antesDesc = valorAtual;
      valorAtual = antesDesc * (1 - taxaPerc / 100);
      valorDesconto = antesDesc - valorAtual;
    }

    const formatar = (n) =>
      n.toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    return {
      valorBase,
      valorBaseFormatado: formatar(valorBase),
      valorLucro,
      valorLucroFormatado: formatar(valorLucro),
      valorDesconto,
      valorDescontoFormatado: formatar(valorDesconto),
      diferencaLiquida: valorAtual - valorBase,
      diferencaLiquidaFormatada: formatar(Math.abs(valorAtual - valorBase)),
      valorFinal: valorAtual,
      valorFinalFormatado: formatar(valorAtual),
    };
  };

  const calcularValorFinalRegime = (valorOriginalStr, considerarMarkup = false) => {
    const det = obterDetalhamentoRegime(valorOriginalStr, considerarMarkup);
    return det ? det.valorFinalFormatado : "";
  };

  // Cálculo ISOLADO exclusivo da aba Grupos
  const obterDetalhamentoGrupo = (valorOriginalStr) => {
    if (!valorOriginalStr || valorOriginalStr.trim() === "" || valorOriginalStr === "0,00") {
      return null;
    }

    const valorLimpo = String(valorOriginalStr).replace(/\./g, "").replace(",", ".");
    const valorBase = parseFloat(valorLimpo);
    if (isNaN(valorBase) || valorBase <= 0) return null;

    let valorAtual = valorBase;
    let valorLucro = 0;
    let valorDesconto = 0;

    const markupPerc = Math.min(Math.max(parseInt(grupoMarkupPercentual, 10) || 0, 0), 99);
    if (markupPerc > 0) {
      const comMarkup = valorBase / (1 - markupPerc / 100);
      valorLucro = comMarkup - valorBase;
      valorAtual = comMarkup;
    }

    const taxaPerc = Math.min(Math.max(parseInt(grupoDescontoPercentual, 10) || 0, 0), 100);
    if (taxaPerc > 0) {
      const antesDesc = valorAtual;
      valorAtual = antesDesc * (1 - taxaPerc / 100);
      valorDesconto = antesDesc - valorAtual;
    }

    const formatar = (n) =>
      n.toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });

    return {
      valorBase,
      valorBaseFormatado: formatar(valorBase),
      valorLucro,
      valorLucroFormatado: formatar(valorLucro),
      valorDesconto,
      valorDescontoFormatado: formatar(valorDesconto),
      valorFinal: valorAtual,
      valorFinalFormatado: formatar(valorAtual),
    };
  };

  const calcularValorFinalGrupo = (valorOriginalStr) => {
    const det = obterDetalhamentoGrupo(valorOriginalStr);
    return det ? det.valorFinalFormatado : "";
  };

  const calcularDetalhesParcelaEspecial = (valorBaseStr, regimeId) => {
    if (!valorBaseStr || valorBaseStr.trim() === "" || valorBaseStr === "0,00") return null;

    const baseNum = parseFloat(String(valorBaseStr).replace(/\./g, "").replace(",", ".")) || 0;
    if (baseNum <= 0) return null;

    const lucroStr = especialLucrosPorRegime[regimeId] || "";
    const lucroNum = parseFloat(String(lucroStr || "0").replace(/\./g, "").replace(",", ".")) || 0;

    const totalComLucro = baseNum + lucroNum;
    const entradaNum = lucroNum;

    const parcelasInformadas = especialParcelasPorRegime[regimeId];
    const qtdParcelasNum = Math.max(parseInt(parcelasInformadas !== undefined && parcelasInformadas !== "" ? parcelasInformadas : "10", 10) || 1, 1);

    const saldoNoCartao = baseNum;
    const valorParcela = saldoNoCartao / qtdParcelasNum;

    return {
      valorBase: baseNum,
      lucro: lucroNum,
      valorTotal: totalComLucro,
      valorTotalFormatado: totalComLucro.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      entradaFormatada: entradaNum.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      parcelas: qtdParcelasNum,
      valorParcelaFormatado: valorParcela.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      saldoRestante: saldoNoCartao,
    };
  };

  const temDescontoAtivo = Boolean((parseInt(descontoPercentual, 10) || 0) > 0);
  const temMarkupAtivo = Boolean((parseInt(markupPercentual, 10) || 0) > 0);

  const temGrupoDescontoAtivo = Boolean((parseInt(grupoDescontoPercentual, 10) || 0) > 0);
  const temGrupoMarkupAtivo = Boolean((parseInt(grupoMarkupPercentual, 10) || 0) > 0);

  const executarLimpeza = () => {
    setClienteNome("");
    setClienteWhatsapp("");

    if (hoteis.length === 1) {
      const unicoHotel = hoteis[0];
      if (unicoHotel.cidade) setCidadeSelecionada(unicoHotel.cidade);
      setHoteisCotacao([criarItemHotelVazio(Date.now())]);
      setTimeout(() => selecionarHotelNoIndice(0, unicoHotel), 0);
    } else {
      setCidadeSelecionada("todas");
      setHoteisCotacao([criarItemHotelVazio(Date.now())]);
    }

    setAbaAtiva("individual");
    setExcursaoRegime("");
    setCheckin(hojeStr);
    setCheckout(somarDias(hojeStr, 1));
    setAdultos("");
    setCriancas("");
    setIdadesCriancas("");
    setEspecialLucrosPorRegime({});
    setEspecialParcelasPorRegime({});
    setMarkupPercentual("");
    setDescontoPercentual("");
    setGrupoMarkupPercentual("");
    setGrupoDescontoPercentual("");
    setApartamentosGrupo([
      {
        id: Date.now(),
        adultos: "",
        criancas: "",
        idadesCriancas: "",
        acomodacao: "",
        valores: {},
      },
    ]);
    setFormaPagamento("");
    setInformacoesImportantes("");
    setAptosRestantes("");
    setLinksGeradosLista([]);
    setIdOrcamentoAtual("");
  };

  const limparFormulario = () => {
    abrirConfirmacao(
      "Limpar Dados",
      "Deseja realmente limpar todos os dados preenchidos deste orçamento?",
      executarLimpeza
    );
  };

  const adicionarApartamentoGrupo = () => {
    setApartamentosGrupo((prev) => [
      ...prev,
      {
        id: Date.now(),
        adultos: "",
        criancas: "",
        idadesCriancas: "",
        acomodacao: "",
        valores: {},
      },
    ]);
  };

  const removerApartamentoGrupo = (id) => {
    if (apartamentosGrupo.length <= 1) {
      abrirAlerta("Atenção", "O orçamento de grupo deve conter pelo menos 1 apartamento.");
      return;
    }
    setApartamentosGrupo((prev) => prev.filter((ap) => ap.id !== id));
  };

  const atualizarApartamentoGrupo = (index, campo, valor) => {
    setApartamentosGrupo((prev) => {
      const novos = [...prev];
      novos[index] = { ...novos[index], [campo]: valor };
      return novos;
    });
  };

  const atualizarValorGrupo = (aptoIndex, regimeId, valor) => {
    const formatado = formatarMoeda(valor);
    setApartamentosGrupo((prev) => {
      const novos = [...prev];
      novos[aptoIndex] = {
        ...novos[aptoIndex],
        valores: {
          ...novos[aptoIndex].valores,
          [regimeId]: formatado,
        },
      };
      return novos;
    });
  };

  const duplicarValoresAptoAnterior = (indexAtual) => {
    if (indexAtual === 0) return;
    setApartamentosGrupo((prev) => {
      const novos = [...prev];
      const aptoAnterior = novos[indexAtual - 1];
      novos[indexAtual] = { 
        ...novos[indexAtual], 
        adultos: aptoAnterior.adultos || "",
        criancas: aptoAnterior.criancas || "",
        idadesCriancas: aptoAnterior.idadesCriancas || "",
        acomodacao: aptoAnterior.acomodacao || "",
        valores: { ...(aptoAnterior.valores || {}) } 
      };
      return novos;
    });
  };

  const formatarDescricaoHospedes = (ad, cr, idades) => {
    const qtdAd = parseInt(ad, 10) || 0;
    const qtdCr = parseInt(cr, 10) || 0;
    const adStr = qtdAd < 10 ? `0${qtdAd}` : `${qtdAd}`;
    let texto = `${adStr} adulto${qtdAd > 1 ? "s" : ""}`;

    if (qtdCr > 0) {
      const crStr = qtdCr < 10 ? `0${qtdCr}` : `${qtdCr}`;
      texto += ` + ${crStr} criança${qtdCr > 1 ? "s" : ""}`;
      if (idades && idades.trim()) {
        texto += ` (${idades.trim()})`;
      }
    }
    return texto;
  };

  const formatarDatas = () => {
    if (!checkin || !checkout) return "";
    const [anoIn, mesIn, diaIn] = checkin.split("-");
    const [anoOut, mesOut, diaOut] = checkout.split("-");
    return `${diaIn}/${mesIn} a ${diaOut}/${mesOut}/${anoOut}`;
  };

  const numCriancas = parseInt(criancas, 10) || 0;

  // Validações por aba
  const hotelPrincipalTemAptos = Boolean(hotelSelecionado?.tiposApto && hotelSelecionado.tiposApto.length > 0);
  const gruposTodosAptosValidos = !hotelPrincipalTemAptos || apartamentosGrupo.every((ap) => Boolean(ap.acomodacao));

  const validarItensAtivos = () => {
    if (itensAtivos.some((it) => !it.hotel)) {
      return { ok: false, motivo: "Selecione uma hospedagem para cada opção adicionada." };
    }

    if (abaAtiva === "individual" || abaAtiva === "especial") {
      const comErroTarifa = itensAtivos.find((it) => Boolean(it.alertaTarifario));
      if (comErroTarifa) {
        return { ok: false, motivo: `Ajuste o período da estadia para ${comErroTarifa.hotel.nome}.` };
      }
      const semApto = itensAtivos.find(
        (it) => it.hotel?.tiposApto?.length > 0 && !it.aptoSelecionado
      );
      if (semApto) {
        return { ok: false, motivo: `Selecione o tipo de apartamento cotado em ${semApto.hotel.nome}.` };
      }
      return { ok: true };
    }

    if (abaAtiva === "excursoes") {
      const semApto = itensAtivos.find(
        (it) => it.hotel?.tiposApto?.length > 0 && it.excursaoAptosSelecionados.length === 0
      );
      if (semApto) {
        return { ok: false, motivo: `Selecione pelo menos um tipo de apartamento em ${semApto.hotel.nome}.` };
      }
      if (!excursaoRegime) {
        return { ok: false, motivo: "Selecione o regime de pensão para gerar a cotação de excursão." };
      }
      return { ok: true };
    }

    // Grupos
    if (itemPrincipal.alertaTarifario) {
      return { ok: false, motivo: itemPrincipal.alertaTarifario };
    }
    if (!gruposTodosAptosValidos) {
      return { ok: false, motivo: "Selecione o tipo de acomodação de cada apartamento para gerar a prévia do grupo." };
    }
    return { ok: true };
  };

  const validacaoAtual = validarItensAtivos();
  const formularioAbaAtualValido = validacaoAtual.ok;

  // Analisa parques em comum entre os hotéis do comparativo para evitar duplicação no WhatsApp
  const analisarParquesComparativo = (itens) => {
    if (itens.length <= 1) {
      return {
        todosIguais: true,
        parquesComuns: itens[0]?.parquesMarcados || [],
        tituloComum: formatarTituloOrtografico(itens[0]?.hotel?.tituloInclusoPacote),
      };
    }

    const listas = itens.map((it) => it.parquesMarcados || []);
    const intersecao = listas[0].filter((p) => listas.every((l) => l.includes(p)));
    const todosIguais =
      listas.every((l) => l.length === intersecao.length) && intersecao.length > 0;

    return {
      todosIguais,
      parquesComuns: intersecao,
      tituloComum: formatarTituloOrtografico(itens[0]?.hotel?.tituloInclusoPacote),
    };
  };

  const gerarTextoZap = (registrosSalvos = null, modo = "copiar") => {
    if (!formularioAbaAtualValido) {
      return validacaoAtual.motivo || "Preencha os campos obrigatórios para gerar a prévia.";
    }

    const iconeParque = modo === "copiar" ? "👉" : "•";
    const iconeCartao = modo === "copiar" ? "💳 " : "";
    const iconeAviso = modo === "copiar" ? "⚠️ " : "*Atenção:* ";
    const iconeLink = modo === "copiar" ? "🔗 " : "";
    const iconeId = modo === "copiar" ? "🆔 " : "";

    let texto = "";

    // 1. Saudação inicial
    if (clienteNome.trim()) {
      if (abaAtiva === "excursoes") {
        texto += `Olá! *${clienteNome.trim().toUpperCase()}*! Segue orçamento para sua Excursão:\n\n`;
      } else if (isMultiHotelAtivo) {
        texto += `Olá, *${clienteNome.trim().toUpperCase()}*! Segue seu comparativo de orçamento:\n\n`;
      } else {
        texto += `Olá, *${clienteNome.trim().toUpperCase()}*! Segue seu orçamento:\n\n`;
      }
    } else if (abaAtiva === "excursoes") {
      texto += `Olá! Segue orçamento para sua Excursão:\n\n`;
    }

    // ==================== MODO MULTI-HOTEL (2+ HOTÉIS EM INDIVIDUAL OU EXCURSÕES) ====================
    if (isMultiHotelAtivo) {
      texto += `*Período:* ${formatarDatas()}\n`;

      if (abaAtiva === "individual") {
        let textoHospedes = `${adultos || 0} adulto(s)`;
        if (numCriancas > 0) {
          textoHospedes += ` e ${numCriancas} criança(s)`;
          if (idadesCriancas.trim()) {
            textoHospedes += ` (${idadesCriancas.trim()})`;
          }
        }
        texto += `*Hóspedes:* ${textoHospedes}\n`;
      } else if (abaAtiva === "excursoes") {
        const regimeObj = REGIMES_OPCOES.find((r) => r.id === excursaoRegime);
        texto += `*Regime:* ${regimeObj ? regimeObj.label : excursaoRegime}\n`;
      }
      texto += `\n`;

      const { parquesComuns, tituloComum } = analisarParquesComparativo(itensAtivos);
      if (parquesComuns.length > 0) {
        texto += `*${tituloComum}:*\n`;
        parquesComuns.forEach((p) => {
          texto += `${iconeParque} ${p}\n`;
        });
        texto += `\n`;
      }

      let algumAllInclusive = false;
      const descricoesAllInclusive = [];

      itensAtivos.forEach((item, idx) => {
        const h = item.hotel;
        const regSalvo = registrosSalvos?.[idx];

        texto += `*${idx + 1}. ${h.nome.toUpperCase()}*`;
        if (abaAtiva === "individual" && item.aptoSelecionado) {
          texto += ` (${item.aptoSelecionado})`;
        }
        texto += `\n`;

        const parquesExclusivos = (item.parquesMarcados || []).filter(
          (p) => !parquesComuns.includes(p)
        );
        if (parquesExclusivos.length > 0) {
          texto += `Incluso no pacote:\n${iconeParque} ${parquesExclusivos.join(", ")}\n\n`;
        }

        if (abaAtiva === "individual") {
          const regimesComValor = REGIMES_OPCOES.filter((r) => {
            const val = item.regimesValores[r.id];
            return val && val.trim() !== "" && val.trim() !== "0,00" && val.trim() !== "0";
          });

          if (regimesComValor.length > 0) {
            regimesComValor.forEach((reg) => {
              if (reg.id === "all_inclusive") {
                algumAllInclusive = true;
                if (h.allInclusiveDescricao?.trim()) {
                  descricoesAllInclusive.push(`*${h.nome}:* ${h.allInclusiveDescricao.trim()}`);
                }
              }
              const valorFinal = calcularValorFinalRegime(item.regimesValores[reg.id], true);
              texto += `• ${reg.label}: *R$ ${valorFinal}*\n`;
            });
          } else {
            texto += `_Valores sob consulta_\n`;
          }
        } else if (abaAtiva === "excursoes") {
          if (excursaoRegime === "all_inclusive") {
            algumAllInclusive = true;
            if (h.allInclusiveDescricao?.trim()) {
              descricoesAllInclusive.push(`*${h.nome}:* ${h.allInclusiveDescricao.trim()}`);
            }
          }

          const hTemAptos = Boolean(h.tiposApto && h.tiposApto.length > 0);
          item.excursaoAptosSelecionados.forEach((nomeApto) => {
            const valoresApto = item.excursaoValores[nomeApto] || {};
            const ocupacoesPreenchidas = OCUPACOES_EXCURSAO.filter((oc) => {
              const v = valoresApto[oc.id];
              return v && v.trim() !== "" && v.trim() !== "0,00" && v.trim() !== "0";
            });

            if (hTemAptos) {
              texto += `*Acomodação: ${nomeApto}*\n`;
            }

            if (ocupacoesPreenchidas.length > 0) {
              ocupacoesPreenchidas.forEach((oc) => {
                const valorFinal = calcularValorFinalRegime(valoresApto[oc.id], true);
                texto += `• ${oc.label}: *R$ ${valorFinal}*\n`;
              });
            } else {
              texto += `_Valores sob consulta_\n`;
            }
          });
        }

        const urlHotel = regSalvo?.urlCompleta || (typeof window !== "undefined" ? `${window.location.origin}/o/${gerarSlug(h.nome)}-...` : "");
        if (urlHotel) {
          const urlSemProtocolo = urlHotel.replace(/^https?:\/\//, "");
          texto += `\n${iconeLink}*Fotos e Vídeos (${h.nome}):* 👇\n${urlSemProtocolo}\n`;
        }

        texto += `\n\n`;
      });

      if (algumAllInclusive && descricoesAllInclusive.length > 0) {
        const unicas = Array.from(new Set(descricoesAllInclusive));
        texto += `🍽️ *All Inclusive Incluso:*\n${unicas.join("\n")}\n\n`;
      }

      if (temDescontoAtivo) {
        texto += `🔥 *Promoção especial com desconto exclusivo!*\n\n`;
      }

      if (formaPagamento && formaPagamento.trim()) {
        texto += `${iconeCartao}*Formas de Pagamento:*\n${formaPagamento.trim()}\n\n`;
      }

      if (informacoesImportantes && informacoesImportantes.trim()) {
        texto += `*Informações Importantes:*\n${informacoesImportantes.trim()}\n\n`;
      }

      if (aptosRestantes) {
        texto += `${iconeAviso}Restam apenas ${aptosRestantes} apartamentos disponíveis!\n\n`;
      }

      texto += `_Oferta sujeita a alteração e disponibilidade sem prévio aviso._\n`;

      if (registrosSalvos && registrosSalvos.length > 0) {
        const idsStr = registrosSalvos.map((r) => `#${r.idDoc.slice(0, 6).toUpperCase()}`).join(" | ");
        texto += `${iconeId}*IDs:* ${idsStr}`;
      }

      return texto;
    }

    // ==================== MODO HOTEL ÚNICO ====================
    const hotelUnico = itemPrincipal.hotel;
    const parquesUnico = itemPrincipal.parquesMarcados || [];
    const aptoUnico = itemPrincipal.aptoSelecionado;
    const regimesUnico = itemPrincipal.regimesValores || {};

    texto += `*${hotelUnico.nome.toUpperCase()}*\n`;
    texto += `${formatarDatas()}\n\n`;

    if (parquesUnico.length > 0) {
      const tituloInclusoTratado = formatarTituloOrtografico(hotelUnico.tituloInclusoPacote);
      texto += `*${tituloInclusoTratado}:*\n`;
      parquesUnico.forEach((p) => {
        texto += `${iconeParque} ${p}\n`;
      });
      texto += `\n`;
    }

    const mostrarTituloValores = hotelUnico.mostrarTituloValores !== false;
    const tituloValores = hotelUnico.tituloValoresCustomizado?.trim() || "Valor total do pacote:";
    if (mostrarTituloValores && tituloValores.length > 0) {
      texto += `*${tituloValores}*\n\n`;
    }

    let temAllInclusiveCotado = false;

    if (abaAtiva === "individual" || abaAtiva === "especial") {
      let textoHospedes = `${adultos || 0} adulto(s)`;
      if (numCriancas > 0) {
        textoHospedes += ` e ${numCriancas} criança(s)`;
        if (idadesCriancas.trim()) {
          textoHospedes += ` (${idadesCriancas.trim()})`;
        }
      }
      texto += `*${textoHospedes}*\n`;
      if (aptoUnico) {
        texto += `Acomodação: ${aptoUnico}\n\n`;
      } else {
        texto += `\n`;
      }

      const regimesComValor = REGIMES_OPCOES.filter((r) => {
        const val = regimesUnico[r.id];
        return val && val.trim() !== "" && val.trim() !== "0,00" && val.trim() !== "0";
      });

      regimesComValor.forEach((reg) => {
        if (reg.id === "all_inclusive") {
          temAllInclusiveCotado = true;
        }

        if (abaAtiva === "especial") {
          const valorComDesconto = calcularValorFinalRegime(regimesUnico[reg.id], false);
          const det = calcularDetalhesParcelaEspecial(valorComDesconto, reg.id);
          if (det) {
            texto += `*${reg.label}:*\nR$ ${det.valorTotalFormatado}\n`;
            if (det.saldoRestante > 0) {
              if (det.lucro > 0) {
                texto += `entrada de ${det.entradaFormatada} + ${det.parcelas} X ${det.valorParcelaFormatado} no cartão sem juros\n\n`;
              } else {
                texto += `${det.parcelas} X ${det.valorParcelaFormatado} no cartão sem juros\n\n`;
              }
            } else {
              texto += `\n`;
            }
          }
        } else {
          const valorFinal = calcularValorFinalRegime(regimesUnico[reg.id], true);
          texto += `*${reg.label}:*\nR$ ${valorFinal}\n\n`;
        }
      });
    } else if (abaAtiva === "excursoes") {
      const regimeObj = REGIMES_OPCOES.find((r) => r.id === excursaoRegime);
      const nomeRegimeExcursao = regimeObj ? regimeObj.label : excursaoRegime;
      if (excursaoRegime === "all_inclusive") {
        temAllInclusiveCotado = true;
      }

      texto += `Regime: *${nomeRegimeExcursao}*\n\n`;

      const hTemAptos = Boolean(hotelUnico.tiposApto && hotelUnico.tiposApto.length > 0);
      itemPrincipal.excursaoAptosSelecionados.forEach((nomeApto) => {
        const valoresApto = itemPrincipal.excursaoValores[nomeApto] || {};
        const ocupacoesPreenchidas = OCUPACOES_EXCURSAO.filter((oc) => {
          const v = valoresApto[oc.id];
          return v && v.trim() !== "" && v.trim() !== "0,00" && v.trim() !== "0";
        });

        if (hTemAptos) {
          texto += `*Acomodação: ${nomeApto}*\n`;
        }

        if (ocupacoesPreenchidas.length > 0) {
          ocupacoesPreenchidas.forEach((oc) => {
            const valorFinal = calcularValorFinalRegime(valoresApto[oc.id], true);
            texto += `• ${oc.label}: *R$ ${valorFinal}*\n`;
          });
        } else {
          texto += `_Valores sob consulta_\n`;
        }
        texto += `\n`;
      });
    } else {
      // MODO GRUPOS (usa exclusivamente calcularValorFinalGrupo isolado)
      apartamentosGrupo.forEach((ap) => {
        const descHosp = formatarDescricaoHospedes(ap.adultos, ap.criancas, ap.idadesCriancas);
        texto += `*${descHosp}*\n`;
        if (ap.acomodacao) {
          texto += `Acomodação: ${ap.acomodacao}\n\n`;
        } else {
          texto += `\n`;
        }

        const regimesComValor = REGIMES_OPCOES.filter((r) => {
          const val = ap.valores[r.id];
          return val && val.trim() !== "" && val.trim() !== "0,00" && val.trim() !== "0";
        });

        if (regimesComValor.length > 0) {
          regimesComValor.forEach((reg) => {
            if (reg.id === "all_inclusive") {
              temAllInclusiveCotado = true;
            }
            const valorFinalGrupo = calcularValorFinalGrupo(ap.valores[reg.id]);
            texto += `${reg.label}\nR$ ${valorFinalGrupo}\n\n`;
          });
        } else {
          texto += `_Valores sob consulta_\n\n`;
        }
      });
    }

    if (temAllInclusiveCotado && hotelUnico.allInclusiveDescricao && hotelUnico.allInclusiveDescricao.trim()) {
      texto += `🍽️ *All Inclusive Incluso no Pacote:*\n${hotelUnico.allInclusiveDescricao.trim()}\n\n`;
    }

    const descontoVisivel = abaAtiva === "grupos" ? temGrupoDescontoAtivo : temDescontoAtivo;
    if (descontoVisivel) {
      texto += `🔥 *Promoção especial com desconto exclusivo!*\n\n`;
    }

    if (formaPagamento && formaPagamento.trim()) {
      texto += `${iconeCartao}*Formas de Pagamento:*\n${formaPagamento.trim()}\n\n`;
    }

    if (informacoesImportantes && informacoesImportantes.trim()) {
      texto += `*Informações Importantes:*\n${informacoesImportantes.trim()}\n\n`;
    }

    if (aptosRestantes) {
      texto += `${iconeAviso}Restam apenas ${aptosRestantes} apartamentos disponíveis!\n\n`;
    }

    const primeiroRegistro = registrosSalvos?.[0] || linksGeradosLista[0];
    const finalUrl = primeiroRegistro?.urlCompleta || (typeof window !== "undefined" ? window.location.origin : "");
    if (finalUrl) {
      const urlSemProtocolo = finalUrl.replace(/^https?:\/\//, "");
      texto += `${iconeLink}*Clique e veja Fotos e Vídeos:* 👇\n${urlSemProtocolo}\n\n`;
    }
    texto += `_Oferta sujeita a alteração e disponibilidade sem prévio aviso._\n`;

    const idFinal = primeiroRegistro?.idDoc || idOrcamentoAtual;
    if (idFinal) {
      const idCurto = idFinal.slice(0, 6).toUpperCase();
      texto += `${iconeId}*ID:* #${idCurto}`;
    }

    return texto;
  };

  const processarGravacaoOrcamento = async () => {
    if (!formularioAbaAtualValido) {
      abrirAlerta("Atenção", validacaoAtual.motivo || "Preencha todos os campos obrigatórios antes de gerar.");
      return null;
    }

    let hospedesFormatado = `${adultos || 1} Adulto(s)`;
    if (numCriancas > 0) {
      hospedesFormatado += ` e ${numCriancas} Criança(s)`;
      if (idadesCriancas.trim()) {
        hospedesFormatado += ` (${idadesCriancas.trim()})`;
      }
    }

    const apartamentosTratados = apartamentosGrupo.map((ap) => {
      const valoresComCalculoGrupo = {};
      Object.keys(ap.valores || {}).forEach((k) => {
        valoresComCalculoGrupo[k] = calcularValorFinalGrupo(ap.valores[k]);
      });

      return {
        ...ap,
        valores: valoresComCalculoGrupo,
        titulo: formatarDescricaoHospedes(ap.adultos, ap.criancas, ap.idadesCriancas),
      };
    });

    const taxaPercNum =
      abaAtiva === "grupos"
        ? Math.min(Math.max(parseInt(grupoDescontoPercentual, 10) || 0, 0), 100)
        : Math.min(Math.max(parseInt(descontoPercentual, 10) || 0, 0), 100);

    const markupPercNum =
      abaAtiva === "grupos"
        ? Math.min(Math.max(parseInt(grupoMarkupPercentual, 10) || 0, 0), 99)
        : abaAtiva === "individual" || abaAtiva === "excursoes"
        ? Math.min(Math.max(parseInt(markupPercentual, 10) || 0, 0), 99)
        : 0;

    const grupoComparativoId = isMultiHotelAtivo
      ? `CMP-${Math.random().toString(36).substring(2, 7).toUpperCase()}`
      : null;

    // Prevalece o WhatsApp do colaborador caso cadastrado; senão usa o WhatsApp principal da empresa
    const whatsappAtendimento =
      (agencia?.whatsappUsuario || "").replace(/\D/g, "") ||
      (agencia?.whatsapp || "").replace(/\D/g, "") ||
      "";

    const registrosSalvos = [];

    for (let idx = 0; idx < itensAtivos.length; idx++) {
      const item = itensAtivos[idx];
      const h = item.hotel;
      const hTemAptos = Boolean(h.tiposApto && h.tiposApto.length > 0);

      let regimesFiltradosGravar = [];
      let excursoesEstruturadas = null;

      if (abaAtiva === "excursoes") {
        const regimeObj = REGIMES_OPCOES.find((r) => r.id === excursaoRegime);
        const nomeRegimeExcursao = regimeObj ? regimeObj.label : excursaoRegime;

        excursoesEstruturadas = item.excursaoAptosSelecionados.map((nomeApto) => {
          const valoresApto = item.excursaoValores[nomeApto] || {};
          const ocupacoes = [];

          OCUPACOES_EXCURSAO.forEach((oc) => {
            const valRaw = valoresApto[oc.id];
            if (valRaw && valRaw.trim() !== "" && valRaw.trim() !== "0,00" && valRaw.trim() !== "0") {
              const valFinal = calcularValorFinalRegime(valRaw, true);
              ocupacoes.push({
                id: oc.id,
                label: oc.label,
                valor: valFinal,
              });
              regimesFiltradosGravar.push({
                id: `${oc.id}_${nomeApto}`,
                nome: hTemAptos
                  ? `${nomeApto} - ${oc.label} (${nomeRegimeExcursao})`
                  : `${oc.label} (${nomeRegimeExcursao})`,
                valor: valFinal,
              });
            }
          });

          return {
            acomodacao: nomeApto,
            regime: nomeRegimeExcursao,
            ocupacoes,
          };
        });
      } else {
        regimesFiltradosGravar = REGIMES_OPCOES.filter((r) => {
          const val = item.regimesValores[r.id];
          return val && val.trim() !== "" && val.trim() !== "0,00" && val.trim() !== "0";
        }).map((r) => {
          const isIndividual = abaAtiva === "individual";
          const valorBaseCalc = calcularValorFinalRegime(item.regimesValores[r.id], isIndividual);
          const objReg = {
            id: r.id,
            nome: r.label,
            valor: valorBaseCalc,
          };

          if (abaAtiva === "especial") {
            const det = calcularDetalhesParcelaEspecial(valorBaseCalc, r.id);
            if (det) {
              objReg.valor = det.valorTotalFormatado;
              objReg.custo = det.valorBase.toLocaleString("pt-BR", { minimumFractionDigits: 2 });
              objReg.lucro = det.entradaFormatada;
              objReg.entrada = det.entradaFormatada;
              objReg.condicaoEspecial = {
                entrada: det.entradaFormatada,
                parcelas: det.parcelas,
                valorParcela: det.valorParcelaFormatado,
              };
            }
          }

          return objReg;
        });
      }

      const dadosOrcamento = {
        agenciaId: agencia?.id || "avulso",
        tipoOrcamento: abaAtiva,
        grupoComparativoId,
        comparativoInfo: isMultiHotelAtivo
          ? {
              indice: idx + 1,
              total: itensAtivos.length,
              hoteisNomes: itensAtivos.map((it) => it.hotel?.nome).filter(Boolean),
            }
          : null,
        clienteNome: clienteNome.trim().toUpperCase() || null,
        clienteWhatsapp: clienteWhatsapp.replace(/\D/g, "") || null,
        hotel: {
          nome: h.nome,
          cidade: h.cidade || "Caldas Novas",
          estado: h.estado || "GO",
          logoUrl: h.logoUrl || "",
          localizacao: h.localizacao || "",
          descricao: h.descricao || "",
          observacoes: h.observacoes || "",
          checkinHora: h.checkinHora || "14:00",
          checkoutHora: h.checkoutHora || "11:00",
          videoUrl: h.videoUrl || "",
          fotos: h.fotos || [],
          tiposApto: h.tiposApto || [],
          tituloInclusoPacote: formatarTituloOrtografico(h.tituloInclusoPacote),
          parquesDisponiveis: h.parquesDisponiveis || [],
          allInclusiveDescricao: h.allInclusiveDescricao || "",
          tituloFotosParque: h.tituloFotosParque || "Fotos dos Parques Aquáticos",
          fotosParque: h.fotosParque || [],
          tituloVideoParque: h.tituloVideoParque || "Vídeo dos Parques Aquáticos",
          videoParqueUrl: h.videoParqueUrl || "",
          mostrarTituloValores: h.mostrarTituloValores !== false,
          tituloValoresCustomizado: h.tituloValoresCustomizado || "Valor total do pacote:",
        },
        acomodacaoEscolhida:
          abaAtiva === "excursoes"
            ? item.excursaoAptosSelecionados.join(", ")
            : item.aptoSelecionado || null,
        agencia: {
          nome: agencia?.nome || "Caldas Novas Viagens",
          whatsapp: whatsappAtendimento,
          cadastur: agencia?.cadastur || "",
        },
        criadoPor: {
          nome: agencia?.nomeUsuario || agencia?.nome || "Colaborador",
          login: agencia?.loginUsuario || agencia?.usuario || "",
          whatsapp: (agencia?.whatsappUsuario || "").replace(/\D/g, "") || "",
          permissao: agencia?.permissao || "gestor",
        },
        checkin,
        checkout,
        periodoFormatado: formatarDatas(),
        adultos: adultos || "1",
        criancas: criancas || "0",
        idadesCriancas: numCriancas > 0 ? idadesCriancas.trim() : "",
        hospedes:
          abaAtiva === "grupos"
            ? `Grupo com ${apartamentosGrupo.length} apartamento(s)`
            : abaAtiva === "excursoes"
            ? `Excursão (${item.excursaoAptosSelecionados.length} tipo(s) de apto)`
            : hospedesFormatado,
        parques: item.parquesMarcados,
        regimes: regimesFiltradosGravar,
        apartamentosGrupo: abaAtiva === "grupos" ? apartamentosTratados : null,
        excursoesDados: abaAtiva === "excursoes" ? excursoesEstruturadas : null,
        formaPagamento,
        informacoesImportantes: informacoesImportantes.trim() || null,
        aptosRestantes,
        markupAplicado: markupPercNum > 0 ? String(markupPercNum) : null,
        descontoAplicado: taxaPercNum > 0 ? { tipo: "porcentagem", valor: String(taxaPercNum) } : null,
        criadoEm: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, "orcamentos"), dadosOrcamento);
      const slugHotel = gerarSlug(h.nome);
      const codigoCurto = docRef.id.slice(0, 6);
      const urlCompleta = `${window.location.origin}/o/${slugHotel}-${codigoCurto}`;

      registrosSalvos.push({
        hotelNome: h.nome,
        urlCompleta,
        idDoc: docRef.id,
      });
    }

    setLinksGeradosLista(registrosSalvos);
    if (registrosSalvos[0]) {
      setIdOrcamentoAtual(registrosSalvos[0].idDoc);
    }

    return registrosSalvos;
  };

  const salvarEGerarLink = async () => {
    try {
      setSalvando(true);
      const registros = await processarGravacaoOrcamento();
      if (!registros) return;

      const textoFinal = gerarTextoZap(registros, "copiar");
      navigator.clipboard.writeText(textoFinal);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch (err) {
      console.error("Erro ao salvar orçamento:", err);
      abrirAlerta("Erro de Conexão", "Não foi possível conectar com o Firebase. Verifique sua conexão.");
    } finally {
      setSalvando(false);
    }
  };

  const salvarEEnviarZapCliente = async () => {
    const zapPuro = clienteWhatsapp.replace(/\D/g, "");
    if (!clienteNome.trim() || zapPuro.length < 10) {
      abrirAlerta(
        "Dados Incompletos",
        "Para enviar diretamente, informe o nome e o número de WhatsApp completo com DDD."
      );
      return;
    }

    try {
      setEnviandoZap(true);
      const registros = await processarGravacaoOrcamento();
      if (!registros) return;

      const textoSeguro = gerarTextoZap(registros, "enviar");
      const textoCopiar = gerarTextoZap(registros, "copiar");
      navigator.clipboard.writeText(textoCopiar);

      const numeroFormatado = zapPuro.startsWith("55") ? zapPuro : `55${zapPuro}`;
      const urlWhatsapp = `https://wa.me/${numeroFormatado}?text=${encodeURIComponent(textoSeguro)}`;

      window.open(urlWhatsapp, "_blank");
    } catch (err) {
      console.error("Erro ao salvar e enviar:", err);
      abrirAlerta("Erro de Conexão", "Não foi possível gravar os dados para envio.");
    } finally {
      setEnviandoZap(false);
    }
  };

  const podeEnviarDireto = Boolean(
    clienteNome.trim().length > 0 &&
    clienteWhatsapp.replace(/\D/g, "").length >= 10 &&
    formularioAbaAtualValido
  );

  const opcoesCriancasHotel = (hotelSelecionado?.opcoesCriancas || []).filter(
    (op) => Boolean(op && op.trim().length > 0)
  );

  const ehGestor = !agencia?.permissao || agencia.permissao === "gestor";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-12 font-sans relative">
      <header className="bg-brand-900 text-white px-4 py-3 shadow-md sticky top-0 z-30 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-brand-700 p-2 rounded-lg text-white">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-base leading-tight tracking-wide">Fast Orçamento</h1>
            <p className="text-[11px] text-brand-100 flex items-center gap-1.5">
              <span>{agencia?.nome || "Painel da Agência"}</span>
              {agencia?.nomeUsuario && (
                <span className="bg-brand-800/80 px-1.5 py-0.2 rounded text-[10px] text-emerald-300">
                  {agencia.nomeUsuario} ({ehGestor ? "Gestor" : "Usuário"})
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/orcamentos"
            className="flex items-center gap-1.5 bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
            title="Ver Cotações Salvas"
          >
            <FileText className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Cotações</span>
          </Link>

          {ehGestor && (
            <>
              <Link
                href="/hoteis"
                className="flex items-center gap-1.5 bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
              >
                <Hotel className="w-4 h-4" />
                <span className="hidden sm:inline">Meus Hotéis</span>
              </Link>

              <button
                type="button"
                onClick={abrirModalEquipe}
                className="flex items-center gap-1.5 bg-brand-800 hover:bg-brand-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition"
                title="Gerenciar Equipa de Utilizadores"
              >
                <Users className="w-4 h-4 text-blue-300" />
                <span className="hidden sm:inline">Equipa</span>
              </button>
            </>
          )}

          <button
            onClick={salvarEGerarLink}
            disabled={salvando || enviandoZap || !formularioAbaAtualValido}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-3.5 py-2 rounded-lg shadow transition disabled:opacity-50"
          >
            {salvando ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : copiado ? (
              <Check className="w-4 h-4 text-emerald-200" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{salvando ? "Gerando..." : copiado ? "Copiado!" : "Gerar e Copiar"}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            title="Sair da conta"
            className="p-2 text-brand-200 hover:text-white hover:bg-brand-800 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 grid grid-cols-1 md:grid-cols-2 gap-6 mt-2">
        <div className="space-y-4">
          
          {/* ================= SELETOR DE 4 ABAS ================= */}
          <div className="bg-slate-200/80 p-1 rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-1 border border-slate-300 shadow-inner">
            <button
              type="button"
              onClick={() => mudarAba("individual")}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                abaAtiva === "individual"
                  ? "bg-white text-brand-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Individual</span>
            </button>

            <button
              type="button"
              onClick={() => mudarAba("grupos")}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                abaAtiva === "grupos"
                  ? "bg-brand-900 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>Grupos</span>
            </button>

            <button
              type="button"
              onClick={() => mudarAba("excursoes")}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                abaAtiva === "excursoes"
                  ? "bg-blue-700 text-white shadow-sm"
                  : "text-blue-900 hover:text-blue-950"
              }`}
            >
              <Bus className="w-3.5 h-3.5 shrink-0" />
              <span>Excursões</span>
            </button>

            <button
              type="button"
              onClick={() => mudarAba("especial")}
              className={`py-2 px-2 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 ${
                abaAtiva === "especial"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "text-amber-800 hover:text-amber-950"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Especial</span>
            </button>
          </div>

          {/* ================= QUADRO: DADOS DO CLIENTE ================= */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <User className="w-4 h-4 text-brand-700" />
                Dados do Cliente <span className="text-[10px] text-slate-400 font-normal lowercase">(opcional)</span>
              </label>

              <button
                type="button"
                onClick={limparFormulario}
                className="text-xs text-slate-500 hover:text-red-600 flex items-center gap-1 font-semibold px-2 py-1 rounded-lg hover:bg-red-50 border border-slate-200 hover:border-red-200 transition"
                title="Limpar todos os campos desta cotação"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpar Dados</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Nome do Cliente</label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                  <input
                    type="text"
                    placeholder="EX: JOÃO SILVA"
                    value={clienteNome}
                    onChange={(e) => setClienteNome(e.target.value.toUpperCase())}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg py-2 pl-8 pr-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-900 font-medium uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">WhatsApp com DDD</label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ex: 11999999999"
                    value={clienteWhatsapp}
                    onChange={(e) => setClienteWhatsapp(e.target.value.replace(/\D/g, ""))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg py-2 pl-8 pr-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-900 font-medium"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ================= ESCOLHA DA CIDADE E HOSPEDAGEM(NS) ================= */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-brand-700" />
                Escolha a Cidade
              </label>
              <select
                value={cidadeSelecionada}
                onChange={handleCidadeChange}
                className="w-full bg-slate-50 border border-slate-300 text-slate-800 rounded-lg p-2.5 text-xs md:text-sm font-semibold focus:ring-2 focus:ring-brand-900 outline-none"
              >
                <option value="todas">-- Todas as Cidades --</option>
                {cidadesDisponiveis.map((cid) => (
                  <option key={cid} value={cid}>
                    {cid}
                  </option>
                ))}
              </select>
            </div>

            {hoteis.length === 0 ? (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                Nenhuma hospedagem cadastrada.{" "}
                {ehGestor && (
                  <Link href="/hoteis" className="underline font-bold">
                    Clique aqui para cadastrar a primeira.
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {itensAtivos.map((item, idx) => {
                  const h = item.hotel;
                  const hTemAptos = Boolean(h?.tiposApto && h.tiposApto.length > 0);

                  return (
                    <div
                      key={item.uid}
                      className={
                        isMultiHotelAtivo
                          ? "p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                          : "space-y-2.5"
                      }
                    >
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <Hotel className="w-3.5 h-3.5 text-brand-700" />
                          {isMultiHotelAtivo ? `Hospedagem #${idx + 1}` : "Escolha sua Hospedagem"}
                        </label>

                        <div className="flex items-center gap-2">
                          {idx === 0 && ehGestor && (
                            <Link href="/hoteis" className="text-xs text-brand-700 hover:underline font-semibold">
                              + Gerenciar
                            </Link>
                          )}
                          {isMultiHotelAtivo && idx > 0 && (
                            <button
                              type="button"
                              onClick={() => removerHotelComparativo(idx)}
                              className="text-xs text-red-600 hover:bg-red-50 px-2 py-0.5 rounded font-semibold flex items-center gap-1 transition"
                            >
                              <Trash2 className="w-3 h-3" /> Remover
                            </button>
                          )}
                        </div>
                      </div>

                      {hoteisFiltradosPorCidade.length === 0 ? (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500 italic">
                          Nenhum hotel cadastrado nesta cidade. Selecione outra cidade acima.
                        </div>
                      ) : (
                        <select
                          value={h?.id || ""}
                          onChange={(e) => {
                            const escolhido = hoteis.find((ht) => ht.id === e.target.value) || null;
                            selecionarHotelNoIndice(idx, escolhido);
                          }}
                          className="w-full bg-white border border-slate-300 text-slate-900 rounded-lg p-2.5 text-sm font-semibold focus:ring-2 focus:ring-brand-900 outline-none"
                        >
                          <option value="">-- Selecione uma hospedagem --</option>
                          {hoteisFiltradosPorCidade.map((ht) => (
                            <option key={ht.id} value={ht.id}>
                              {ht.nome}
                            </option>
                          ))}
                        </select>
                      )}

                      {/* SELEÇÃO DE APTO ÚNICO (INDIVIDUAL / ESPECIAL) */}
                      {(abaAtiva === "individual" || abaAtiva === "especial") && hTemAptos && (
                        <div className="pt-1.5">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-bold text-slate-700 uppercase flex items-center gap-1">
                              <BedDouble className="w-3.5 h-3.5 text-brand-700" />
                              Tipo de Apartamento *
                            </label>
                            {!item.aptoSelecionado && (
                              <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                Obrigatório
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {h.tiposApto.map((ap, apIdx) => (
                              <button
                                key={apIdx}
                                type="button"
                                onClick={() => selecionarAptoNoIndice(idx, ap.nome)}
                                className={`text-xs px-3 py-1.5 rounded-xl border font-bold transition shadow-xs ${
                                  item.aptoSelecionado === ap.nome
                                    ? "bg-brand-900 text-white border-brand-900 shadow-sm"
                                    : "bg-white text-slate-700 border-slate-300 hover:border-brand-900 hover:bg-slate-50"
                                }`}
                              >
                                {ap.nome}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* SELEÇÃO MÚLTIPLA DE APTOS (EXCURSÕES) */}
                      {abaAtiva === "excursoes" && hTemAptos && (
                        <div className="pt-1.5">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-bold text-slate-700 uppercase flex items-center gap-1">
                              <BedDouble className="w-3.5 h-3.5 text-blue-700" />
                              Tipos de Apto (1 ou mais) *
                            </label>
                            {item.excursaoAptosSelecionados.length === 0 && (
                              <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                                Selecione ao menos 1
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {h.tiposApto.map((ap, apIdx) => {
                              const marcado = item.excursaoAptosSelecionados.includes(ap.nome);
                              return (
                                <button
                                  key={apIdx}
                                  type="button"
                                  onClick={() => toggleAptoExcursaoNoIndice(idx, ap.nome)}
                                  className={`text-xs px-3 py-1.5 rounded-xl border font-bold transition flex items-center gap-1.5 shadow-xs ${
                                    marcado
                                      ? "bg-blue-700 text-white border-blue-700 shadow-sm"
                                      : "bg-white text-slate-700 border-slate-300 hover:border-blue-700 hover:bg-blue-50/40"
                                  }`}
                                >
                                  <span
                                    className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                      marcado ? "bg-white text-blue-700 border-white" : "border-slate-300"
                                    }`}
                                  >
                                    {marcado && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                  </span>
                                  <span>{ap.nome}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* ALERTA TARIFÁRIO ESPECÍFICO DO HOTEL */}
                      {item.alertaTarifario && abaAtiva !== "excursoes" && (
                        <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center gap-2 text-xs text-amber-800">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span className="font-medium">{item.alertaTarifario}</span>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* BOTÃO PARA ADICIONAR MAIS HOTÉIS (INDIVIDUAL E EXCURSÕES) */}
                {permiteMultiHotel && hotelSelecionado && (
                  <button
                    type="button"
                    onClick={adicionarHotelComparativo}
                    className="w-full py-2 px-3 rounded-xl border border-dashed border-brand-700 bg-brand-50/60 hover:bg-brand-50 text-brand-900 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                  >
                    <Plus className="w-4 h-4 text-brand-700" />
                    <span>Adicionar outro hotel para comparar</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* ================= DATAS ================= */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2 flex items-center gap-1.5">
              <CalendarIcon className="w-4 h-4 text-brand-700" />
              Período da Estadia
            </label>
            <DateRangePickerModerno
              checkin={checkin}
              checkout={checkout}
              onSelectCheckin={setCheckin}
              onSelectCheckout={setCheckout}
              dataMinima={hojeStr}
            />
          </div>

          {/* ================= CORPO DA ABA EXCURSÕES ================= */}
          {abaAtiva === "excursoes" && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-2.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
                    Regime de Pensão *
                  </label>
                  <select
                    value={excursaoRegime}
                    onChange={(e) => setExcursaoRegime(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl p-2.5 text-sm font-semibold focus:ring-2 focus:ring-blue-700 outline-none"
                  >
                    <option value="">Selecione</option>
                    <option value="sem_refeicao">Sem refeição</option>
                    <option value="cafe">Café da Manhã</option>
                    <option value="cafe_almoco">Café + Almoço</option>
                    <option value="cafe_jantar">Café + Jantar</option>
                    <option value="pensao_completa">Pensão Completa</option>
                    <option value="all_inclusive">All Inclusive</option>
                  </select>
                </div>

                {/* MARK-UP (LINHA 1) */}
                <div className="flex items-center justify-between gap-2 bg-amber-50/90 border border-amber-300 px-3 py-2 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Percent className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      Mark-up <span className="text-[11px] font-medium text-amber-800 lowercase">(divisor %)</span>:
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center bg-white border border-amber-300 rounded-lg overflow-hidden shadow-xs">
                      <span className="bg-amber-600 text-white text-xs font-black px-2.5 py-1 flex items-center justify-center">
                        %
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={markupPercentual}
                        onChange={(e) => {
                          const valorNumerico = e.target.value.replace(/\D/g, "").slice(0, 2);
                          setMarkupPercentual(valorNumerico);
                        }}
                        className="w-16 bg-white py-1 px-2 text-sm text-center font-bold text-amber-950 outline-none"
                      />
                    </div>

                    {markupPercentual !== "" && (
                      <button
                        type="button"
                        onClick={() => setMarkupPercentual("")}
                        className="text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 p-1 rounded-lg transition"
                        title="Limpar mark-up"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* DESCONTO (LINHA 2) */}
                <div className="flex items-center justify-between gap-2 bg-emerald-50/90 border border-emerald-300 px-3 py-2 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                      Desconto:
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center bg-white border border-emerald-300 rounded-lg overflow-hidden shadow-xs">
                      <span className="bg-emerald-600 text-white text-xs font-black px-2.5 py-1 flex items-center justify-center">
                        %
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={descontoPercentual}
                        onChange={(e) => {
                          const valorNumerico = e.target.value.replace(/\D/g, "");
                          setDescontoPercentual(valorNumerico);
                        }}
                        className="w-16 bg-white py-1 px-2 text-sm text-center font-bold text-emerald-950 outline-none"
                      />
                    </div>

                    {descontoPercentual !== "" && (
                      <button
                        type="button"
                        onClick={() => setDescontoPercentual("")}
                        className="text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 p-1 rounded-lg transition"
                        title="Limpar desconto"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* QUADROS DE OCUPAÇÃO POR HOTEL E TIPO DE APARTAMENTO */}
              {itensAtivos.map((item, idx) => {
                if (!item.hotel) return null;
                const hTemAptos = Boolean(item.hotel.tiposApto && item.hotel.tiposApto.length > 0);

                if (item.excursaoAptosSelecionados.length === 0) {
                  return (
                    <div key={item.uid} className="bg-blue-50 border-2 border-dashed border-blue-300 p-5 rounded-2xl text-center space-y-1">
                      <BedDouble className="w-6 h-6 text-blue-600 mx-auto" />
                      <h3 className="font-bold text-xs text-blue-950">{item.hotel.nome}</h3>
                      <p className="text-xs text-blue-800">
                        Selecione um ou mais tipos de apartamento acima para preencher Single a Sêxtuplo.
                      </p>
                    </div>
                  );
                }

                return (
                  <div key={item.uid} className="space-y-3">
                    {isMultiHotelAtivo && (
                      <div className="px-3 py-1.5 bg-blue-900 text-white rounded-lg text-xs font-extrabold uppercase tracking-wide">
                        Opção {idx + 1}: {item.hotel.nome}
                      </div>
                    )}

                    {item.excursaoAptosSelecionados.map((nomeApto) => {
                      const valoresApto = item.excursaoValores[nomeApto] || {};

                      return (
                        <div key={`${item.uid}-${nomeApto}`} className="bg-white p-4 rounded-xl shadow-sm border border-blue-200 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs font-extrabold uppercase text-blue-900 flex items-center gap-1.5">
                              <BedDouble className="w-4 h-4 text-blue-700" />
                              {isMultiHotelAtivo ? `${item.hotel.nome} • ${nomeApto}` : `Tipo de Apartamento: ${nomeApto}`}
                            </span>
                            {hTemAptos && (
                              <button
                                type="button"
                                onClick={() => toggleAptoExcursaoNoIndice(idx, nomeApto)}
                                className="text-[11px] text-slate-400 hover:text-red-600 font-semibold"
                              >
                                Remover
                              </button>
                            )}
                          </div>

                          <div className="space-y-2">
                            {OCUPACOES_EXCURSAO.map((oc) => {
                              const valorAtual = valoresApto[oc.id] || "";
                              const detEx = obterDetalhamentoRegime(valorAtual, true);

                              return (
                                <div key={oc.id} className="space-y-1">
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs font-bold text-slate-700 w-24 shrink-0">
                                      {oc.label}
                                    </span>
                                    <div className="flex-1 relative">
                                      <span className="text-xs font-bold text-slate-400 absolute left-3 top-2.5">
                                        R$
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="0,00"
                                        value={valorAtual}
                                        onChange={(e) => handleValorExcursaoChangeNoIndice(idx, nomeApto, oc.id, e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-300 rounded-lg py-2 pl-9 pr-3 text-sm text-slate-900 font-semibold focus:ring-2 focus:ring-blue-700 outline-none"
                                      />
                                    </div>
                                  </div>

                                  {detEx && (temMarkupAtivo || temDescontoAtivo) && (
                                    <div className="ml-27 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <span className="text-slate-600">
                                        Valor: <strong className="text-slate-800">R$ {detEx.valorBaseFormatado}</strong>
                                      </span>
                                      {detEx.valorLucro > 0 && (
                                        <span className="text-amber-800 font-semibold">
                                          Lucro: <strong className="text-amber-900">+R$ {detEx.valorLucroFormatado}</strong>
                                        </span>
                                      )}
                                      {detEx.valorDesconto > 0 && (
                                        <span className="text-emerald-700 font-semibold">
                                          Desconto: <strong className="text-emerald-800">-R$ {detEx.valorDescontoFormatado}</strong>
                                        </span>
                                      )}
                                      <span className="text-slate-900 font-extrabold bg-white px-2 py-0.5 rounded border border-slate-300">
                                        Total: R$ {detEx.valorFinalFormatado}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* ================= CORPO DA ABA INDIVIDUAL E ESPECIAL ================= */}
          {(abaAtiva === "individual" || abaAtiva === "especial") && (
            <>
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Adultos</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Ex: 2"
                      value={adultos}
                      onChange={(e) => setAdultos(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Crianças</label>
                    <input
                      type="number"
                      min="0"
                      placeholder="Ex: 0"
                      value={criancas}
                      onChange={(e) => setCriancas(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm"
                    />
                  </div>
                </div>

                {numCriancas > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5 mb-1">
                      <Baby className="w-3.5 h-3.5 text-brand-700" />
                      Idades / Detalhes das Crianças
                    </label>
                    <input
                      type="text"
                      placeholder="Ex: até 12 anos (ou '5 e 9 anos')"
                      value={idadesCriancas}
                      onChange={(e) => setIdadesCriancas(e.target.value)}
                      className="w-full bg-amber-50/60 border border-amber-300 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-900 font-medium"
                    />

                    {opcoesCriancasHotel.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Opções rápidas:</span>
                        {opcoesCriancasHotel.map((opcaoTexto, opIdx) => (
                          <button
                            key={opIdx}
                            type="button"
                            onClick={() => setIdadesCriancas(opcaoTexto)}
                            className={`text-[11px] px-2 py-0.5 rounded-md font-semibold border transition ${
                              idadesCriancas === opcaoTexto
                                ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                                : "bg-white text-slate-700 border-slate-300 hover:bg-amber-50 hover:border-amber-400"
                            }`}
                          >
                            {opcaoTexto}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* MARK-UP E DESCONTO GLOBAIS */}
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                    Regimes de Pensão e Valores (R$)
                  </label>
                  {abaAtiva === "especial" && (
                    <span className="text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Modo Especial (Entrada)
                    </span>
                  )}
                </div>

                {abaAtiva === "individual" && (
                  <div className="flex items-center justify-between gap-2 bg-amber-50/90 border border-amber-300 px-3 py-2 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Percent className="w-4 h-4 text-amber-700 shrink-0" />
                      <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                        Mark-up <span className="text-[11px] font-medium text-amber-800 lowercase">(divisor %)</span>:
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex items-center bg-white border border-amber-300 rounded-lg overflow-hidden shadow-xs">
                        <span className="bg-amber-600 text-white text-xs font-black px-2.5 py-1 flex items-center justify-center">
                          %
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={markupPercentual}
                          onChange={(e) => {
                            const valorNumerico = e.target.value.replace(/\D/g, "").slice(0, 2);
                            setMarkupPercentual(valorNumerico);
                          }}
                          className="w-16 bg-white py-1 px-2 text-sm text-center font-bold text-amber-950 outline-none"
                        />
                      </div>

                      {markupPercentual !== "" && (
                        <button
                          type="button"
                          onClick={() => setMarkupPercentual("")}
                          className="text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 p-1 rounded-lg transition"
                          title="Limpar mark-up"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 bg-emerald-50/90 border border-emerald-300 px-3 py-2 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                      Desconto:
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center bg-white border border-emerald-300 rounded-lg overflow-hidden shadow-xs">
                      <span className="bg-emerald-600 text-white text-xs font-black px-2.5 py-1 flex items-center justify-center">
                        %
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={descontoPercentual}
                        onChange={(e) => {
                          const valorNumerico = e.target.value.replace(/\D/g, "");
                          setDescontoPercentual(valorNumerico);
                        }}
                        className="w-16 bg-white py-1 px-2 text-sm text-center font-bold text-emerald-950 outline-none"
                      />
                    </div>

                    {descontoPercentual !== "" && (
                      <button
                        type="button"
                        onClick={() => setDescontoPercentual("")}
                        className="text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 p-1 rounded-lg transition"
                        title="Limpar desconto"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* QUADROS DE VALORES POR HOTEL COTADO */}
              {itensAtivos.map((item, idx) => {
                const h = item.hotel;
                const hTemAptos = Boolean(h?.tiposApto && h.tiposApto.length > 0);
                const aptoLiberadoItem = !hTemAptos || Boolean(item.aptoSelecionado);

                if (h && !aptoLiberadoItem) {
                  return (
                    <div key={item.uid} className="bg-amber-50 border-2 border-dashed border-amber-300 p-5 rounded-2xl text-center space-y-1">
                      <BedDouble className="w-7 h-7 text-amber-600 mx-auto" />
                      <h3 className="font-bold text-xs text-amber-900">
                        {isMultiHotelAtivo ? `Opção ${idx + 1}: ${h.nome}` : "Selecione o Tipo de Apartamento"}
                      </h3>
                      <p className="text-xs text-amber-700">
                        Clique em uma categoria de apartamento acima para liberar os valores deste hotel.
                      </p>
                    </div>
                  );
                }

                return (
                  <div key={item.uid} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-2">
                    {isMultiHotelAtivo && h && (
                      <div className="pb-2 mb-1 border-b border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-extrabold uppercase text-brand-900">
                          Opção {idx + 1}: {h.nome}
                        </span>
                        {item.aptoSelecionado && (
                          <span className="text-[11px] font-bold bg-brand-50 text-brand-900 px-2 py-0.5 rounded border border-brand-200">
                            {item.aptoSelecionado}
                          </span>
                        )}
                      </div>
                    )}

                    {abaAtiva === "especial" && (
                      <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[10px] font-black uppercase text-slate-400 pb-1 border-b border-slate-100">
                        <span className="sm:col-span-3">Regime</span>
                        <span className="sm:col-span-4 text-center">Custo Base (R$)</span>
                        <span className="sm:col-span-3 text-center text-emerald-700">Entrada (R$)</span>
                        <span className="sm:col-span-2 text-center text-amber-700">Cartão (X)</span>
                      </div>
                    )}

                    {REGIMES_OPCOES.map((reg) => {
                      const valorAtual = item.regimesValores[reg.id] || "";
                      const valorComDesc = calcularValorFinalRegime(valorAtual, false);
                      const detEsp = abaAtiva === "especial" && valorComDesc ? calcularDetalhesParcelaEspecial(valorComDesc, reg.id) : null;
                      const detIndiv = abaAtiva === "individual" ? obterDetalhamentoRegime(valorAtual, true) : null;

                      const lucroRegimeAtual = especialLucrosPorRegime[reg.id] || "";
                      const parcelasRegimeAtual = especialParcelasPorRegime[reg.id] !== undefined ? especialParcelasPorRegime[reg.id] : "10";

                      return (
                        <div key={reg.id} className="space-y-1.5 py-2 border-b border-slate-100 last:border-b-0">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <span className={`text-xs font-semibold text-slate-700 truncate ${abaAtiva === "especial" ? "sm:w-36" : "sm:w-32"}`}>
                              {reg.label}
                            </span>
                            
                            {abaAtiva === "especial" ? (
                              <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <div className="sm:col-span-5">
                                  <label className="text-[10px] font-bold text-slate-500 uppercase block sm:hidden mb-0.5">
                                    Custo Base (R$)
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="0,00"
                                    value={valorAtual}
                                    onChange={(e) => handleValorChangeNoIndice(idx, reg.id, e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm text-slate-900 font-semibold focus:ring-2 focus:ring-brand-900 outline-none"
                                  />
                                </div>

                                <div className="sm:col-span-4">
                                  <label className="text-[10px] font-bold text-emerald-700 uppercase block sm:hidden mb-0.5">
                                    Entrada (R$)
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="0,00"
                                    value={lucroRegimeAtual}
                                    onChange={(e) => handleLucroRegimeChange(reg.id, e.target.value)}
                                    className="w-full bg-emerald-50/70 border border-emerald-300 rounded-lg p-2 text-sm text-emerald-950 font-bold focus:ring-2 focus:ring-emerald-700 outline-none"
                                  />
                                </div>

                                <div className="sm:col-span-3">
                                  <label className="text-[10px] font-bold text-amber-800 uppercase block sm:hidden mb-0.5">
                                    Parcelas Cartão
                                  </label>
                                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5">
                                    <input
                                      type="number"
                                      min="1"
                                      max="24"
                                      placeholder="10"
                                      value={parcelasRegimeAtual}
                                      onChange={(e) => handleParcelasRegimeChange(reg.id, e.target.value)}
                                      className="w-12 bg-white border border-slate-200 rounded p-1 text-center text-xs font-bold text-slate-900 outline-none focus:ring-1 focus:ring-amber-600"
                                    />
                                    <span className="text-[11px] font-bold text-slate-600">X</span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex-1">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0,00"
                                  value={valorAtual}
                                  onChange={(e) => handleValorChangeNoIndice(idx, reg.id, e.target.value)}
                                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm text-slate-900 font-semibold focus:ring-2 focus:ring-brand-900 outline-none"
                                />
                              </div>
                            )}
                          </div>

                          {detIndiv && (temMarkupAtivo || temDescontoAtivo) && (
                            <div className="sm:ml-32 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="text-slate-600">
                                Valor: <strong className="text-slate-800">R$ {detIndiv.valorBaseFormatado}</strong>
                              </span>

                              {detIndiv.valorLucro > 0 && (
                                <span className="text-amber-800 font-semibold">
                                  Lucro: <strong className="text-amber-900">+R$ {detIndiv.valorLucroFormatado}</strong>
                                </span>
                              )}

                              {detIndiv.valorDesconto > 0 && (
                                <span className="text-emerald-700 font-semibold">
                                  Desconto: <strong className="text-emerald-800">-R$ {detIndiv.valorDescontoFormatado}</strong>
                                </span>
                              )}

                              <span className="text-slate-900 font-extrabold bg-white px-2 py-0.5 rounded border border-slate-300">
                                Total: R$ {detIndiv.valorFinalFormatado}
                              </span>
                            </div>
                          )}

                          {detEsp && (
                            <div className="p-2.5 bg-amber-50/90 border border-amber-200 rounded-lg text-xs text-amber-950 flex flex-wrap items-center justify-between gap-1 sm:ml-36">
                              <div>
                                <span className="text-slate-500 font-medium">Total do Pacote: </span>
                                <strong className="text-slate-900 font-black">R$ {detEsp.valorTotalFormatado}</strong>
                              </div>
                              <div className="text-[11px] font-bold text-amber-900">
                                {detEsp.lucro > 0 ? (
                                  <>entrada de {detEsp.entradaFormatada} + {detEsp.parcelas} X {detEsp.valorParcelaFormatado} no cartão sem juros</>
                                ) : (
                                  <>{detEsp.parcelas} X {detEsp.valorParcelaFormatado} no cartão sem juros</>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </>
          )}

          {/* ================= CORPO DA ABA GRUPOS ================= */}
          {abaAtiva === "grupos" && (
            <div className="space-y-3">
              {/* MARK-UP E DESCONTO ISOLADOS DA ABA GRUPOS */}
              <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-2">
                <label className="text-xs font-bold text-slate-800 uppercase tracking-wider block">
                  Ajuste Financeiro do Grupo (R$)
                </label>

                {/* MARK-UP GRUPO */}
                <div className="flex items-center justify-between gap-2 bg-amber-50/90 border border-amber-300 px-3 py-2 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Percent className="w-4 h-4 text-amber-700 shrink-0" />
                    <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      Mark-up <span className="text-[11px] font-medium text-amber-800 lowercase">(divisor %)</span>:
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center bg-white border border-amber-300 rounded-lg overflow-hidden shadow-xs">
                      <span className="bg-amber-600 text-white text-xs font-black px-2.5 py-1 flex items-center justify-center">
                        %
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={grupoMarkupPercentual}
                        onChange={(e) => {
                          const valorNumerico = e.target.value.replace(/\D/g, "").slice(0, 2);
                          setGrupoMarkupPercentual(valorNumerico);
                        }}
                        className="w-16 bg-white py-1 px-2 text-sm text-center font-bold text-amber-950 outline-none"
                      />
                    </div>

                    {grupoMarkupPercentual !== "" && (
                      <button
                        type="button"
                        onClick={() => setGrupoMarkupPercentual("")}
                        className="text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 p-1 rounded-lg transition"
                        title="Limpar mark-up do grupo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* DESCONTO GRUPO */}
                <div className="flex items-center justify-between gap-2 bg-emerald-50/90 border border-emerald-300 px-3 py-2 rounded-xl">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
                      Desconto:
                    </span>
                  </div>
                  
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex items-center bg-white border border-emerald-300 rounded-lg overflow-hidden shadow-xs">
                      <span className="bg-emerald-600 text-white text-xs font-black px-2.5 py-1 flex items-center justify-center">
                        %
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={grupoDescontoPercentual}
                        onChange={(e) => {
                          const valorNumerico = e.target.value.replace(/\D/g, "");
                          setGrupoDescontoPercentual(valorNumerico);
                        }}
                        className="w-16 bg-white py-1 px-2 text-sm text-center font-bold text-emerald-950 outline-none"
                      />
                    </div>

                    {grupoDescontoPercentual !== "" && (
                      <button
                        type="button"
                        onClick={() => setGrupoDescontoPercentual("")}
                        className="text-slate-500 hover:text-red-600 bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 p-1 rounded-lg transition"
                        title="Limpar desconto do grupo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <BedDouble className="w-4 h-4 text-brand-700" />
                  Apartamentos do Grupo ({apartamentosGrupo.length})
                </label>
                <button
                  type="button"
                  onClick={adicionarApartamentoGrupo}
                  className="bg-brand-900 hover:bg-brand-950 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Apartamento
                </button>
              </div>

              <div 
                className="max-h-[620px] overflow-y-auto pr-2 space-y-4 rounded-xl border border-slate-200 p-2 bg-slate-100/50 shadow-inner"
                style={{
                  scrollbarWidth: "auto",
                  scrollbarColor: "#94a3b8 #f1f5f9",
                }}
              >
                {apartamentosGrupo.map((apto, index) => {
                  const numCrApto = parseInt(apto.criancas, 10) || 0;
                  const aptoQuartoEscolhido = !hotelPrincipalTemAptos || Boolean(apto.acomodacao);

                  return (
                    <div key={apto.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between border-b pb-2">
                        <span className="font-extrabold text-xs text-brand-900 uppercase">
                          Apartamento #{index + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          {index > 0 && (
                            <button
                              type="button"
                              onClick={() => duplicarValoresAptoAnterior(index)}
                              className="text-[11px] font-semibold text-brand-700 hover:text-brand-900 flex items-center gap-1 bg-brand-50 px-2 py-0.5 rounded"
                              title="Copiar configuração do apartamento anterior"
                            >
                              <CopyPlus className="w-3 h-3" />
                              Repetir Apto #{index}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => removerApartamentoGrupo(apto.id)}
                            className="text-slate-400 hover:text-red-600 p-1 rounded"
                            title="Remover apartamento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {hotelPrincipalTemAptos && (
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold uppercase text-slate-700 flex items-center gap-1">
                              <BedDouble className="w-3.5 h-3.5 text-brand-700" />
                              Tipo de Apartamento deste Quarto *
                            </label>
                            {!apto.acomodacao && (
                              <span className="text-[10px] text-amber-700 font-bold bg-amber-50 px-2 py-0.2 rounded border border-amber-200">
                                Obrigatório
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {hotelSelecionado.tiposApto.map((tipoAp, tipoIdx) => (
                              <button
                                key={tipoIdx}
                                type="button"
                                onClick={() => atualizarApartamentoGrupo(index, "acomodacao", tipoAp.nome)}
                                className={`text-xs px-2.5 py-1 rounded-lg border font-bold transition ${
                                  apto.acomodacao === tipoAp.nome
                                    ? "bg-brand-900 text-white border-brand-900 shadow-sm"
                                    : "bg-white text-slate-700 border-slate-300 hover:border-brand-900 hover:bg-slate-50"
                                }`}
                              >
                                {tipoAp.nome}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {!aptoQuartoEscolhido ? (
                        <div className="p-3 bg-amber-50/70 border border-dashed border-amber-300 rounded-xl text-center">
                          <p className="text-xs text-amber-800 font-semibold">
                            Selecione o tipo de apartamento deste quarto acima para preencher hóspedes e valores.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3 pt-1 animate-in fade-in">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                                Adultos
                              </label>
                              <input
                                type="number"
                                min="1"
                                placeholder="Ex: 2"
                                value={apto.adultos}
                                onChange={(e) => atualizarApartamentoGrupo(index, "adultos", e.target.value)}
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-semibold outline-none focus:ring-1 focus:ring-brand-900"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">
                                Crianças
                              </label>
                              <input
                                type="number"
                                min="0"
                                placeholder="Ex: 0"
                                value={apto.criancas}
                                onChange={(e) => atualizarApartamentoGrupo(index, "criancas", e.target.value)}
                                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-900 font-semibold outline-none focus:ring-1 focus:ring-brand-900"
                              />
                            </div>
                          </div>

                          {numCrApto > 0 && (
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-700 flex items-center gap-1 mb-0.5">
                                <Baby className="w-3.5 h-3.5 text-brand-700" />
                                Idades / Detalhes das Crianças
                              </label>
                              <input
                                type="text"
                                placeholder="Ex: 13 anos (ou '5 e 9 anos')"
                                value={apto.idadesCriancas || ""}
                                onChange={(e) => atualizarApartamentoGrupo(index, "idadesCriancas", e.target.value)}
                                className="w-full bg-amber-50/60 border border-amber-300 rounded-lg p-2 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-brand-900"
                              />

                              {opcoesCriancasHotel.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 pt-1">
                                  {opcoesCriancasHotel.map((opTexto, opIdx) => (
                                    <button
                                      key={opIdx}
                                      type="button"
                                      onClick={() => atualizarApartamentoGrupo(index, "idadesCriancas", opTexto)}
                                      className={`text-[10px] px-2 py-0.5 rounded font-semibold border transition ${
                                        apto.idadesCriancas === opTexto
                                          ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                                          : "bg-white text-slate-700 border-slate-300 hover:bg-amber-50"
                                      }`}
                                    >
                                      {opTexto}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <span className="text-[11px] font-bold uppercase text-slate-500 block">
                              Valores para este Apto (R$):
                            </span>
                            {REGIMES_OPCOES.map((reg) => {
                              const valAptoReg = apto.valores[reg.id] || "";
                              const detGrupo = obterDetalhamentoGrupo(valAptoReg);

                              return (
                                <div key={reg.id} className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-slate-700 w-36 truncate">{reg.label}</span>
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="0,00"
                                      value={valAptoReg}
                                      onChange={(e) => atualizarValorGrupo(index, reg.id, e.target.value)}
                                      className="flex-1 bg-slate-50 border border-slate-300 rounded-lg p-1.5 text-xs text-slate-900 font-semibold focus:ring-1 focus:ring-brand-900 outline-none"
                                    />
                                  </div>

                                  {detGrupo && (temGrupoMarkupAtivo || temGrupoDescontoAtivo) && (
                                    <div className="ml-36 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-[10px]">
                                      <span className="text-slate-600">
                                        Base: <strong className="text-slate-800">R$ {detGrupo.valorBaseFormatado}</strong>
                                      </span>
                                      {detGrupo.valorLucro > 0 && (
                                        <span className="text-amber-800 font-semibold">
                                          Lucro: <strong className="text-amber-900">+R$ {detGrupo.valorLucroFormatado}</strong>
                                        </span>
                                      )}
                                      {detGrupo.valorDesconto > 0 && (
                                        <span className="text-emerald-700 font-semibold">
                                          Desc.: <strong className="text-emerald-800">-R$ {detGrupo.valorDescontoFormatado}</strong>
                                        </span>
                                      )}
                                      <span className="text-slate-900 font-extrabold bg-white px-1.5 py-0.5 rounded border border-slate-300">
                                        Total: R$ {detGrupo.valorFinalFormatado}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= INCLUSÕES, PARQUES E BENEFÍCIOS ================= */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
            {itensAtivos.map((item, idx) => {
              const h = item.hotel;
              if (!h) {
                if (idx > 0) return null;
                return (
                  <div key={item.uid}>
                    <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-2">
                      Parques e Benefícios
                    </label>
                    <p className="text-xs text-slate-400 italic">
                      Selecione uma hospedagem acima para carregar as opções de inclusões.
                    </p>
                  </div>
                );
              }

              return (
                <div key={item.uid} className={idx > 0 ? "pt-3 border-t border-slate-100" : ""}>
                  <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block mb-2">
                    {isMultiHotelAtivo
                      ? `Inclusos • ${h.nome}`
                      : h.tituloInclusoPacote
                      ? formatarTituloOrtografico(h.tituloInclusoPacote)
                      : "Parques e Benefícios"}
                  </label>

                  {h.parquesDisponiveis?.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {h.parquesDisponiveis.map((parque) => {
                        const ativo = item.parquesMarcados.includes(parque);
                        return (
                          <button
                            key={parque}
                            type="button"
                            onClick={() => toggleParqueNoIndice(idx, parque)}
                            className={`text-xs text-left p-2.5 rounded-lg border flex items-center gap-2 font-medium transition ${
                              ativo
                                ? "bg-brand-50 border-brand-700 text-brand-900 font-semibold"
                                : "bg-slate-50 border-slate-200 text-slate-400"
                            }`}
                          >
                            <div
                              className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                                ativo ? "bg-brand-900 border-brand-900 text-white" : "border-slate-300"
                              }`}
                            >
                              {ativo && <Check className="w-2.5 h-2.5" />}
                            </div>
                            <span className="truncate">{parque}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">
                      Nenhum benefício cadastrado para esta hospedagem.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* ================= APTOS RESTANTES, FORMA DE PAGAMENTO E INFORMAÇÕES IMPORTANTES ================= */}
          <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-600 uppercase block mb-1">Aptos Disponíveis</label>
              <input
                type="text"
                placeholder="Ex: 2"
                value={aptosRestantes}
                onChange={(e) => setAptosRestantes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                Forma de Pagamento (Linhas no WhatsApp)
              </label>
              <textarea
                rows={3}
                value={formaPagamento}
                onChange={(e) => setFormaPagamento(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-900 font-medium resize-y leading-relaxed"
                placeholder={"• Em até 10x sem juros\n• Com desconto especial no PIX"}
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 uppercase block mb-1">
                Informações Importantes <span className="text-[10px] text-slate-400 font-normal lowercase">(opcional)</span>
              </label>
              <textarea
                rows={3}
                value={informacoesImportantes}
                onChange={(e) => setInformacoesImportantes(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-brand-900 font-medium resize-y leading-relaxed"
                placeholder="Escreva aqui regras, horários de check-in, documentação necessária ou recados extras..."
              />
            </div>
          </div>
        </div>

        {/* ================= PRÉVIA DO WHATSAPP ================= */}
        <div className="md:sticky md:top-20 h-fit space-y-3">
          <div className="bg-white p-4 rounded-xl shadow-md border border-slate-200">
            <div className="flex flex-wrap items-center justify-between border-b pb-3 mb-3 gap-2">
              <span className="text-xs font-bold uppercase text-brand-900 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-brand-700" />
                Prévia do WhatsApp
                {isMultiHotelAtivo && (
                  <span className="text-purple-700 text-[10px] lowercase font-bold">
                    ({itensAtivos.length} hotéis)
                  </span>
                )}
                {abaAtiva === "grupos" && <span className="text-emerald-700 text-[10px] lowercase font-normal">(modo grupos)</span>}
                {abaAtiva === "excursoes" && <span className="text-blue-700 text-[10px] lowercase font-normal">(modo excursões)</span>}
                {abaAtiva === "especial" && <span className="text-amber-700 text-[10px] lowercase font-normal">(modo especial)</span>}
              </span>

              <div className="flex items-center gap-2">
                {podeEnviarDireto && (
                  <button
                    onClick={salvarEEnviarZapCliente}
                    disabled={enviandoZap || salvando}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition shadow disabled:opacity-50"
                    title={`Salvar e enviar diretamente para ${clienteNome}`}
                  >
                    {enviandoZap ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>{enviandoZap ? "Enviando..." : "Salvar / Enviar"}</span>
                  </button>
                )}

                <button
                  onClick={salvarEGerarLink}
                  disabled={salvando || enviandoZap || !formularioAbaAtualValido}
                  className="bg-brand-900 hover:bg-brand-950 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition shadow disabled:opacity-50"
                >
                  {salvando ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : copiado ? (
                    <Check className="w-3.5 h-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{salvando ? "Salvando..." : copiado ? "Copiado!" : "Salvar e Copiar"}</span>
                </button>
              </div>
            </div>

            <div className="bg-[#f0f4f2] p-4 rounded-lg font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed shadow-inner border border-slate-200">
              {gerarTextoZap(linksGeradosLista.length > 0 ? linksGeradosLista : null, "copiar")}
            </div>

            {linksGeradosLista.length > 0 && (
              <div className="mt-3 space-y-2">
                {linksGeradosLista.map((reg, rIdx) => (
                  <div
                    key={reg.idDoc}
                    className="p-2.5 bg-brand-50 border border-brand-200 rounded-xl flex items-center justify-between"
                  >
                    <div className="truncate mr-2">
                      <p className="text-[10px] font-bold uppercase text-brand-800">
                        {linksGeradosLista.length > 1
                          ? `Vitrine #${rIdx + 1} • ${reg.hotelNome}`
                          : "Vitrine Ativa"}
                      </p>
                      <p className="text-xs text-brand-950 truncate font-mono">{reg.urlCompleta}</p>
                    </div>
                    <a
                      href={reg.urlCompleta}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-brand-900 text-white p-2 rounded-lg hover:bg-brand-950 transition shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ================= MODAL: GESTÃO DA EQUIPA ================= */}
      {modalEquipeAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-2xl rounded-2xl p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-brand-100 text-brand-900 rounded-lg">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">Equipa da Agência</h3>
                  <p className="text-xs text-slate-500">Cadastre e controle os utilizadores que podem gerar orçamentos</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  cancelarEdicaoUsuario();
                  setModalEquipeAberto(false);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCriarUsuario} className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-brand-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4" /> {usuarioEditandoId ? "Editar Colaborador" : "Novo Colaborador"}
                </span>
                {usuarioEditandoId && (
                  <button
                    type="button"
                    onClick={cancelarEdicaoUsuario}
                    className="text-xs text-slate-500 hover:text-slate-800 font-semibold"
                  >
                    Cancelar Edição
                  </button>
                )}
              </div>

              {erroUsuario && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-2.5 rounded-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{erroUsuario}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Nome Completo *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Carlos Oliveira"
                    value={novoUsuario.nome}
                    onChange={(e) => setNovoUsuario({ ...novoUsuario, nome: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-brand-900"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">E-mail / Login *</label>
                  <input
                    type="text"
                    required
                    placeholder="carlos@agencia.com.br"
                    value={novoUsuario.login}
                    onChange={(e) => setNovoUsuario({ ...novoUsuario, login: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-brand-900"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Senha de Acesso *</label>
                  <input
                    type="text"
                    required
                    placeholder="Senha do colaborador"
                    value={novoUsuario.senha}
                    onChange={(e) => setNovoUsuario({ ...novoUsuario, senha: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-brand-900 font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                    WhatsApp com DDD <span className="text-[10px] text-slate-400 font-normal">(opcional)</span>
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ex: 64999999999 (vazio = empresa)"
                    value={novoUsuario.whatsapp}
                    onChange={(e) =>
                      setNovoUsuario({ ...novoUsuario, whatsapp: e.target.value.replace(/\D/g, "") })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-brand-900 font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-[11px] font-semibold text-slate-600 block mb-1">Permissão</label>
                  <select
                    value={novoUsuario.permissao}
                    onChange={(e) => setNovoUsuario({ ...novoUsuario, permissao: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg p-2 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-brand-900 font-medium"
                  >
                    <option value="usuario">Usuário (Apenas cotações)</option>
                    <option value="gestor">Gestor (Acesso total)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={salvandoUsuario}
                  className="bg-brand-900 hover:bg-brand-950 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 transition shadow disabled:opacity-50"
                >
                  {salvandoUsuario ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  <span>{salvandoUsuario ? "A salvar..." : usuarioEditandoId ? "Atualizar Colaborador" : "Adicionar Colaborador"}</span>
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <span className="text-xs font-bold uppercase text-slate-600 block">Colaboradores Registados</span>

              {carregandoEquipe ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-brand-900" />
                </div>
              ) : usuariosEquipe.length === 0 ? (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-center text-xs text-slate-500">
                  Nenhum utilizador registado ainda nesta agência. Use o formulário acima para convidar o primeiro membro.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                  {usuariosEquipe.map((u) => {
                    const isBloqueado = u.status === "bloqueado";
                    const senhaVisivel = mostrarSenhasEquipe[u.id];

                    return (
                      <div key={u.id} className="p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">{u.nome}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              u.permissao === "gestor" ? "bg-purple-100 text-purple-800" : "bg-blue-100 text-blue-800"
                            }`}>
                              {u.permissao === "gestor" ? "Gestor" : "Usuário"}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isBloqueado ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"
                            }`}>
                              {isBloqueado ? "Bloqueado" : "Ativo"}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
                            <span>Login: <strong className="text-slate-700">{u.login}</strong></span>
                            <span className="flex items-center gap-1">
                              Senha: 
                              <strong className="text-slate-700 font-mono">
                                {senhaVisivel ? u.senha : "••••••••"}
                              </strong>
                              <button
                                type="button"
                                onClick={() => alternarMostrarSenhaEquipe(u.id)}
                                className="text-slate-400 hover:text-slate-600 p-0.5"
                                title={senhaVisivel ? "Ocultar senha" : "Ver senha"}
                              >
                                {senhaVisivel ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </span>
                            <span className="flex items-center gap-1">
                              WhatsApp:
                              <strong className="text-emerald-800 font-mono">
                                {u.whatsapp ? u.whatsapp : "Padrão da empresa"}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => iniciarEdicaoUsuario(u)}
                            className="p-1.5 text-slate-600 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition"
                            title="Editar colaborador"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => alternarStatusUsuario(u.id, u.status)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                              isBloqueado
                                ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                : "bg-red-50 text-red-700 hover:bg-red-100"
                            }`}
                            title={isBloqueado ? "Ativar utilizador" : "Bloquear utilizador"}
                          >
                            {isBloqueado ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            <span>{isBloqueado ? "Ativar" : "Bloquear"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => excluirUsuarioEquipe(u.id, u.nome)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="Excluir colaborador"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DE ALERTA E CONFIRMAÇÃO ================= */}
      {modalConfig.aberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-sm rounded-2xl p-6 shadow-2xl border border-slate-100 space-y-4">
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${
                modalConfig.tipo === "confirm" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"
              }`}>
                {modalConfig.tipo === "confirm" ? (
                  <HelpCircle className="w-6 h-6" />
                ) : (
                  <AlertCircle className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900 leading-tight">
                  {modalConfig.titulo}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Fast Orçamento</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-medium">
              {modalConfig.mensagem}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {modalConfig.tipo === "confirm" ? (
                <>
                  <button
                    type="button"
                    onClick={fecharModal}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (modalConfig.onConfirm) modalConfig.onConfirm();
                      fecharModal();
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition shadow"
                  >
                    Confirmar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={fecharModal}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-brand-900 hover:bg-brand-950 transition shadow"
                >
                  Entendido
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FastOrcamento() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-900" />
      </div>
    }>
      <GeradorOrcamentoConteudo />
    </Suspense>
  );
}
