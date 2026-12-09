import React, { cache } from "react";
import { db } from "../../../lib/firebase";
import {
  doc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  documentId,
  limit,
} from "firebase/firestore";
import VitrineClient from "./VitrineClient";

export const dynamic = "force-dynamic";

const serializarFirestore = (obj) => {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;
  if (typeof obj.toDate === "function") return obj.toDate().toISOString();
  if (typeof obj.seconds === "number") return { seconds: obj.seconds };
  if (Array.isArray(obj)) return obj.map(serializarFirestore);

  const limpo = {};
  for (const chave of Object.keys(obj)) {
    limpo[chave] = serializarFirestore(obj[chave]);
  }
  return limpo;
};

const buscarOrcamentoPorSlug = cache(async (idParam) => {
  if (!idParam) return null;

  try {
    let dadosEncontrados = null;

    // 1. Busca direta pelo ID completo (O(1) - instantânea)
    try {
      const docRef = doc(db, "orcamentos", idParam);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        dadosEncontrados = { id: docSnap.id, ...docSnap.data() };
      }
    } catch {
      // Segue para busca por prefixo curto
    }

    // 2. Busca cirúrgica pelo prefixo de 6 caracteres no ID do documento (sem varrer a coleção)
    if (!dadosEncontrados) {
      const partes = idParam.split("-");
      const codigoFim = partes[partes.length - 1];

      if (codigoFim && codigoFim.length >= 4) {
        const qPrefixo = query(
          collection(db, "orcamentos"),
          where(documentId(), ">=", codigoFim),
          where(documentId(), "<=", `${codigoFim}\uf8ff`),
          limit(1)
        );
        const snapPrefixo = await getDocs(qPrefixo);
        if (!snapPrefixo.empty) {
          const docEncontrado = snapPrefixo.docs[0];
          dadosEncontrados = { id: docEncontrado.id, ...docEncontrado.data() };
        }
      }
    }

    if (!dadosEncontrados) return null;

    // 3. Sincroniza configurações atualizadas do hotel (limit(1) para resposta imediata)
    if (dadosEncontrados.hotel?.nome) {
      try {
        const qHotel = query(
          collection(db, "hoteis"),
          where("nome", "==", dadosEncontrados.hotel.nome),
          limit(1)
        );
        const snapH = await getDocs(qHotel);
        if (!snapH.empty) {
          const dadosHotelAtual = snapH.docs[0].data();

          if (
            (!dadosEncontrados.hotel.fotosParque || dadosEncontrados.hotel.fotosParque.length === 0) &&
            dadosHotelAtual.fotosParque?.length > 0
          ) {
            dadosEncontrados.hotel.fotosParque = dadosHotelAtual.fotosParque;
            dadosEncontrados.hotel.tituloFotosParque =
              dadosHotelAtual.tituloFotosParque || "Fotos dos Parques Aquáticos";
          }

          if (!dadosEncontrados.hotel.videoParqueUrl && dadosHotelAtual.videoParqueUrl) {
            dadosEncontrados.hotel.videoParqueUrl = dadosHotelAtual.videoParqueUrl;
            dadosEncontrados.hotel.tituloVideoParque =
              dadosHotelAtual.tituloVideoParque || "Vídeo dos Parques Aquáticos";
          }

          const flags = [
            "mostrarLocalizacao",
            "mostrarSobre",
            "mostrarVideo",
            "mostrarObs",
            "mostrarFotosGerais",
            "mostrarParques",
            "mostrarVideoParque",
          ];
          flags.forEach((flag) => {
            if (dadosHotelAtual[flag] !== undefined) {
              dadosEncontrados.hotel[flag] = dadosHotelAtual[flag];
            }
          });

          if (dadosHotelAtual.tiposApto?.length > 0) {
            dadosEncontrados.hotel.tiposApto = (dadosEncontrados.hotel.tiposApto || []).map((apto) => {
              const correspondente = dadosHotelAtual.tiposApto.find((t) => t.nome === apto.nome);
              return {
                ...apto,
                descricao: apto.descricao || correspondente?.descricao || "",
                mostrarNoSite: correspondente?.mostrarNoSite !== false && apto.mostrarNoSite !== false,
              };
            });
          }
        }
      } catch {
        // Segue com os dados gravados no orçamento
      }
    }

    return serializarFirestore(dadosEncontrados);
  } catch (err) {
    console.error("Erro ao carregar vitrine:", err);
    return null;
  }
});

export async function generateMetadata({ params }) {
  const orc = await buscarOrcamentoPorSlug(params?.id);
  if (!orc) {
    return {
      title: "Proposta Personalizada",
    };
  }

  const titulo = `${orc.hotel?.nome || "Proposta"} • ${orc.periodoFormatado || ""}`;
  const descricao = `Proposta exclusiva preparada por ${orc.agencia?.nome || "Agência"} • ${orc.hospedes || ""}`;
  const imagemCapa = orc.hotel?.fotos?.[0] || orc.hotel?.logoUrl || undefined;

  return {
    title: titulo,
    description: descricao,
    openGraph: {
      title: titulo,
      description: descricao,
      ...(imagemCapa ? { images: [{ url: imagemCapa }] } : {}),
    },
  };
}

export default async function VitrineOrcamentoPage({ params }) {
  const orcamento = await buscarOrcamentoPorSlug(params?.id);
  return <VitrineClient orcamento={orcamento} />;
}
