import { NextResponse } from "next/server";
import { getAdminDb } from "../../../lib/firebaseAdmin";
import { FieldValue } from "firebase-admin/firestore";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function autenticacaoValida(req) {
  const authHeader = req.headers.get("x-admin-master-key");
  const masterKey = process.env.SENHA_MASTER;
  return Boolean(authHeader && masterKey && authHeader === masterKey);
}

// 1. LISTAR TODAS AS AGÊNCIAS
export async function GET(req) {
  if (!autenticacaoValida(req)) {
    return NextResponse.json({ ok: false, message: "Acesso não autorizado." }, { status: 401 });
  }

  try {
    const adminDb = getAdminDb();
    const snapshot = await adminDb.collection("agencias").get();
    const agencias = [];
    snapshot.forEach((doc) => {
      agencias.push({ id: doc.id, ...doc.data() });
    });

    return NextResponse.json({ ok: true, agencias });
  } catch (err) {
    console.error("Erro ao listar agências:", err);
    return NextResponse.json({ ok: false, message: "Erro ao buscar agências." }, { status: 500 });
  }
}

// 2. CRIAR NOVA AGÊNCIA (COM CLONAGEM ISOLADA DE HOTÉIS)
export async function POST(req) {
  if (!autenticacaoValida(req)) {
    return NextResponse.json({ ok: false, message: "Acesso não autorizado." }, { status: 401 });
  }

  try {
    const adminDb = getAdminDb();
    const body = await req.json();

    const docRef = await adminDb.collection("agencias").add({
      nome: body.nome || "",
      usuario: body.usuario || "",
      senha: body.senha || "",
      whatsapp: body.whatsapp || "",
      cadastur: body.cadastur || "Regular / Ativo",
      permiteTarifario: Boolean(body.permiteTarifario),
      status: "ativo",
      criadoEm: FieldValue.serverTimestamp(),
    });

    const novaAgenciaId = docRef.id;
    let hoteisClonados = 0;

    // Clona os hotéis da agência matriz para a nova agência mantendo contas 100% independentes
    if (body.clonarDeAgenciaId) {
      const snapHoteis = await adminDb
        .collection("hoteis")
        .where("agenciaId", "==", body.clonarDeAgenciaId)
        .get();

      for (const hotelDoc of snapHoteis.docs) {
        const dadosHotel = hotelDoc.data();

        // Cria o novo documento do hotel vinculado exclusivamente à nova agência
        const novoHotelRef = await adminDb.collection("hoteis").add({
          ...dadosHotel,
          agenciaId: novaAgenciaId,
          criadoEm: FieldValue.serverTimestamp(),
        });

        // Clona subcoleção de tarifas (se existir)
        const snapTarifas = await hotelDoc.ref.collection("tarifas").get();
        if (!snapTarifas.empty) {
          const batchTarifas = adminDb.batch();
          snapTarifas.forEach((tarifaDoc) => {
            const novaTarifaRef = novoHotelRef.collection("tarifas").doc();
            batchTarifas.set(novaTarifaRef, tarifaDoc.data());
          });
          await batchTarifas.commit();
        }

        // Clona subcoleção de configurações / regras de crianças (se existir)
        const snapConfigs = await hotelDoc.ref.collection("configuracoes").get();
        if (!snapConfigs.empty) {
          const batchConfigs = adminDb.batch();
          snapConfigs.forEach((configDoc) => {
            const novaConfigRef = novoHotelRef.collection("configuracoes").doc(configDoc.id);
            batchConfigs.set(novaConfigRef, configDoc.data());
          });
          await batchConfigs.commit();
        }

        hoteisClonados++;
      }
    }

    return NextResponse.json({
      ok: true,
      id: novaAgenciaId,
      hoteisClonados,
    });
  } catch (err) {
    console.error("Erro ao criar agência:", err);
    return NextResponse.json({ ok: false, message: "Erro ao cadastrar agência." }, { status: 500 });
  }
}

// 3. EDITAR AGÊNCIA OU MUDAR STATUS
export async function PUT(req) {
  if (!autenticacaoValida(req)) {
    return NextResponse.json({ ok: false, message: "Acesso não autorizado." }, { status: 401 });
  }

  try {
    const adminDb = getAdminDb();
    const { id, dados } = await req.json();
    if (!id || !dados) {
      return NextResponse.json({ ok: false, message: "Dados insuficientes." }, { status: 400 });
    }

    await adminDb.collection("agencias").doc(id).update({
      ...dados,
      atualizadoEm: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erro ao atualizar agência:", err);
    return NextResponse.json({ ok: false, message: "Erro ao atualizar agência." }, { status: 500 });
  }
}

// 4. EXCLUIR AGÊNCIA
export async function DELETE(req) {
  if (!autenticacaoValida(req)) {
    return NextResponse.json({ ok: false, message: "Acesso não autorizado." }, { status: 401 });
  }

  try {
    const adminDb = getAdminDb();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ ok: false, message: "ID não fornecido." }, { status: 400 });
    }

    await adminDb.collection("agencias").doc(id).delete();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Erro ao excluir agência:", err);
    return NextResponse.json({ ok: false, message: "Erro ao excluir agência." }, { status: 500 });
  }
}
