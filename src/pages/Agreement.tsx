import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, LoaderCircle, PenLine, RotateCcw, CheckCircle2, Upload, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { api, ApplicationItem, AdoptionAgreement } from '../lib/api';
import { useAuthStore } from '../stores/auth';
import { useToast } from '../components/Toast';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

// ─── Platform template text ───────────────────────────────────────────────────
const PLATFORM_TEMPLATE = `宠物领养协议书

本协议由以下双方自愿签订：

出让方（宠物主）：_______________
受让方（领养人）：_______________

一、宠物基本信息
本协议所涉宠物为上述申请中描述的宠物，双方均已核实宠物健康状况及相关信息。

二、领养人承诺
1. 领养人承诺善待宠物，提供充足的食物、饮水、居所及必要的医疗保障。
2. 领养人承诺不以任何方式虐待、遗弃或转让该宠物。
3. 领养人承诺在宠物生病时及时就医，保障宠物健康。
4. 领养人承诺在条件允许的情况下，定期向出让方汇报宠物近况。
5. 若领养人因特殊原因无法继续饲养，应优先联系出让方协商处理。

三、出让方承诺
1. 出让方承诺所交付宠物健康状况与描述相符，无隐瞒重大疾病。
2. 出让方已如实告知宠物的性格特点、饮食习惯及注意事项。
3. 宠物交接后，出让方不再对宠物的日常养护负责。

四、违约责任
若领养人违反本协议各项条款，出让方有权要求领养人退还宠物，并保留追究相关责任的权利。

五、协议生效
本协议自双方签字之日起生效，具有法律约束力。

本协议一式两份，双方各执一份。

签署日期：_______________`;

// ─── Canvas signature pad ─────────────────────────────────────────────────────
function SignaturePad({ onSave }: { onSave: (dataUrl: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasStrokes, setHasStrokes] = useState(false);

  const getPos = (e: React.MouseEvent | React.TouchEvent, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    if ('touches' in e) {
      return {
        x: (e.touches[0].clientX - rect.left) * (canvas.width / rect.width),
        y: (e.touches[0].clientY - rect.top) * (canvas.height / rect.height),
      };
    }
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const start = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const pos = getPos(e, canvas);
    drawing.current = true;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    e.preventDefault();
  };

  const move = (e: React.MouseEvent | React.TouchEvent) => {
    if (!drawing.current) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const pos = getPos(e, canvas);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e293b';
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setHasStrokes(true);
    e.preventDefault();
  };

  const end = () => { drawing.current = false; };

  const clear = () => {
    const canvas = canvasRef.current!;
    canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    setHasStrokes(false);
  };

  const save = () => {
    const dataUrl = canvasRef.current!.toDataURL('image/png');
    onSave(dataUrl);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative border-2 border-dashed border-slate-200 rounded-xl overflow-hidden bg-white">
        <canvas
          ref={canvasRef}
          width={600}
          height={200}
          className="w-full touch-none"
          onMouseDown={start} onMouseMove={move} onMouseUp={end} onMouseLeave={end}
          onTouchStart={start} onTouchMove={move} onTouchEnd={end}
        />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {!hasStrokes && <p className="text-slate-200 text-[13px]">请在此处手写签名</p>}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={clear}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 text-slate-500 text-[13px] font-medium active:bg-slate-200"
        >
          <RotateCcw className="w-3.5 h-3.5" /> 清除
        </button>
        <button
          onClick={save}
          disabled={!hasStrokes}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#fbbe30] text-slate-900 text-[13px] font-bold active:scale-[0.98] disabled:opacity-40"
        >
          <PenLine className="w-3.5 h-3.5" /> 确认签名
        </button>
      </div>
    </div>
  );
}

// ─── PDF generation ───────────────────────────────────────────────────────────
async function generatePdf(
  appl: ApplicationItem,
  agreement: AdoptionAgreement,
  adopterName: string,
  ownerName: string,
): Promise<string> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const { width, height } = page.getSize();

  // title
  page.drawText('Pet Adoption Agreement', {
    x: 50, y: height - 60, size: 20, font, color: rgb(0.1, 0.1, 0.1),
  });
  page.drawText(`Application ID: ${appl.id}  |  Pet: ${appl.pet.name}`, {
    x: 50, y: height - 90, size: 11, font, color: rgb(0.4, 0.4, 0.4),
  });

  // template body (simplified: just main points)
  const lines = [
    '', '1. The adopter agrees to provide proper care for the pet.',
    '2. The adopter agrees not to abandon or mistreat the pet.',
    '3. The owner confirms all disclosed information is accurate.',
    '4. This agreement is legally binding upon both parties.',
    '', `Date: ${new Date().toLocaleDateString('zh-CN')}`,
  ];
  let y = height - 130;
  for (const line of lines) {
    page.drawText(line, { x: 50, y, size: 11, font, color: rgb(0.2, 0.2, 0.2) });
    y -= 20;
  }

  // signatures
  const signY = y - 40;
  page.drawText(`Adopter: ${adopterName}`, { x: 50, y: signY, size: 12, font });
  page.drawText(`Owner: ${ownerName}`, { x: 330, y: signY, size: 12, font });

  if (agreement.adopterSignature) {
    try {
      const adopterImg = await doc.embedPng(agreement.adopterSignature);
      const dims = adopterImg.scale(0.3);
      page.drawImage(adopterImg, { x: 50, y: signY - dims.height - 10, width: dims.width, height: dims.height });
    } catch { /* skip if embed fails */ }
  }
  if (agreement.ownerSignature) {
    try {
      const ownerImg = await doc.embedPng(agreement.ownerSignature);
      const dims = ownerImg.scale(0.3);
      page.drawImage(ownerImg, { x: 330, y: signY - dims.height - 10, width: dims.width, height: dims.height });
    } catch { /* skip if embed fails */ }
  }

  const pdfBytes = await doc.save();
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  return URL.createObjectURL(blob);
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function Agreement() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { show: showToast, node: toastNode } = useToast();
  const myId = useAuthStore(s => s.user?.id);
  const myNickname = useAuthStore(s => s.user?.nickname ?? '');

  const [appl, setAppl] = useState<ApplicationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [signing, setSigning] = useState(false);
  const [showPad, setShowPad] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  // custom template upload
  const [customFile, setCustomFile] = useState<string | null>(null);
  const [useCustom, setUseCustom] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.applications.get(Number(id));
      setAppl(data);
    } catch {
      showToast('加载失败', 'error');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // auto-generate PDF once agreement is completed
  useEffect(() => {
    const ag = appl?.agreement as AdoptionAgreement | null | undefined;
    if (ag?.status === 'completed' && !pdfUrl && appl) {
      setGenerating(true);
      const adopterName = appl.user?.nickname ?? '领养人';
      const ownerName = appl.pet.user.nickname ?? '宠物主';
      generatePdf(appl, ag, adopterName, ownerName)
        .then(url => setPdfUrl(url))
        .finally(() => setGenerating(false));
    }
  }, [appl]);

  const handleAdopterSign = async (sig: string) => {
    if (!appl || signing) return;
    setSigning(true);
    try {
      await api.applications.adopterSign(appl.id, sig);
      await load();
      setShowPad(false);
      showToast('签名成功！等待宠主确认', 'success');
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '签名失败', 'error');
    } finally {
      setSigning(false);
    }
  };

  const handleOwnerSign = async (sig: string) => {
    if (!appl || signing) return;
    setSigning(true);
    try {
      await api.applications.ownerSign(appl.id, sig);
      await load();
      setShowPad(false);
      showToast('签名完成！协议已生效', 'success');
    } catch (e: any) {
      showToast(e?.response?.data?.error ?? '签名失败', 'error');
    } finally {
      setSigning(false);
    }
  };

  const handleCustomUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { showToast('文件不能超过 8MB', 'error'); return; }
    const reader = new FileReader();
    reader.onload = () => setCustomFile(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-[#f8f7f5]">
        <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
          <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center"><ArrowLeft className="w-6 h-6" /></button>
          <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">电子协议</h2>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <LoaderCircle className="w-6 h-6 text-[#fbbe30] animate-spin" />
        </div>
      </div>
    );
  }

  if (!appl) return null;

  const ag = appl.agreement as AdoptionAgreement | null | undefined;
  const isOwner = myId === appl.pet.user.id;
  const isAdopter = myId === appl.userId;

  const canAdopterSign = isAdopter && ag?.status === 'pending' && !ag.adopterSignature;
  const canOwnerSign   = isOwner  && ag?.status === 'adopter_signed';
  const isCompleted    = ag?.status === 'completed';

  return (
    <div className="flex flex-col h-full bg-[#f8f7f5]">
      <header className="shrink-0 flex items-center px-2 py-3 bg-white border-b border-slate-100">
        <button onClick={() => navigate(-1)} className="flex size-10 items-center justify-center active:scale-95">
          <ArrowLeft className="w-6 h-6" />
        </button>
        <h2 className="text-lg font-bold text-slate-900 flex-1 text-center pr-10">电子领养协议</h2>
      </header>

      <main className="flex-1 overflow-y-auto pb-8 px-4 py-4 space-y-4">

        {/* 状态banner */}
        <div className={cn(
          'rounded-2xl px-4 py-3 flex items-center gap-2',
          isCompleted ? 'bg-emerald-50' : ag?.status === 'adopter_signed' ? 'bg-amber-50' : 'bg-[#fbbe30]/10'
        )}>
          {isCompleted
            ? <><CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" /><p className="text-[13px] font-bold text-emerald-700">协议已完成签署，具有法律效力</p></>
            : ag?.status === 'adopter_signed'
            ? <><PenLine className="w-4 h-4 text-amber-600 shrink-0" /><p className="text-[13px] font-bold text-amber-700">领养人已签署，等待宠主确认签名</p></>
            : <><PenLine className="w-4 h-4 text-[#b8900a] shrink-0" /><p className="text-[13px] font-bold text-[#b8900a]">请仔细阅读协议，然后完成签名</p></>
          }
        </div>

        {/* 模板选择（领养人发起前，仅宠主可见且协议尚未生成时不显示） */}
        {isOwner && !ag && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3">
            <p className="text-[12px] font-bold text-slate-500">协议模板</p>
            <div className="flex gap-2">
              <button
                onClick={() => setUseCustom(false)}
                className={cn('flex-1 py-2 rounded-xl text-[13px] font-medium border transition-colors',
                  !useCustom ? 'border-[#fbbe30] bg-[#fbbe30]/10 text-[#b8900a]' : 'border-slate-100 bg-slate-50 text-slate-400')}
              >
                平台模板
              </button>
              <button
                onClick={() => setUseCustom(true)}
                className={cn('flex-1 py-2 rounded-xl text-[13px] font-medium border transition-colors',
                  useCustom ? 'border-[#fbbe30] bg-[#fbbe30]/10 text-[#b8900a]' : 'border-slate-100 bg-slate-50 text-slate-400')}
              >
                上传自定义模板
              </button>
            </div>
            {useCustom && (
              <div className="space-y-2">
                <p className="text-[11px] text-slate-400">支持 PDF / Word 格式，大小不超过 8MB。注意：使用自定义合同模板如出现纠纷，不在平台处理范围内。</p>
                {customFile ? (
                  <div className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-xl">
                    <p className="flex-1 text-[12px] text-slate-600 truncate">已选择文件</p>
                    <button onClick={() => setCustomFile(null)}>
                      <X className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 py-3 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer active:bg-slate-50">
                    <Upload className="w-4 h-4 text-slate-400" />
                    <span className="text-[13px] text-slate-400">点击上传文件</span>
                    <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={handleCustomUpload} />
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        {/* 协议正文（平台模板，只读） */}
        {(!useCustom || !customFile) && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100">
            <p className="text-[12px] font-bold text-slate-500 mb-3">协议内容（只读）</p>
            <pre className="text-[12px] text-slate-700 leading-relaxed whitespace-pre-wrap font-sans">{PLATFORM_TEMPLATE}</pre>
          </div>
        )}

        {/* 签名区 */}
        {!isCompleted && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100 space-y-3">
            <p className="text-[12px] font-bold text-slate-500">签名区</p>

            {/* 领养人签名 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[12px] text-slate-600">领养人签名</p>
                {ag?.adopterSignature && <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />已签署</span>}
              </div>
              {ag?.adopterSignature ? (
                <img src={ag.adopterSignature} alt="adopter-sig" className="h-16 object-contain border border-slate-100 rounded-xl px-2" />
              ) : canAdopterSign ? (
                showPad ? (
                  <SignaturePad onSave={handleAdopterSign} />
                ) : (
                  <button
                    onClick={() => setShowPad(true)}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#fbbe30] rounded-xl text-[13px] font-bold text-slate-900 active:scale-[0.98]"
                  >
                    <PenLine className="w-4 h-4" /> 点击签名
                  </button>
                )
              ) : (
                <div className="py-3 bg-slate-50 rounded-xl text-center text-[12px] text-slate-400">等待领养人签署</div>
              )}
            </div>

            {/* 宠主签名 */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-[12px] text-slate-600">宠物主签名</p>
                {ag?.ownerSignature && <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1"><CheckCircle2 className="w-3 h-3" />已签署</span>}
              </div>
              {ag?.ownerSignature ? (
                <img src={ag.ownerSignature} alt="owner-sig" className="h-16 object-contain border border-slate-100 rounded-xl px-2" />
              ) : canOwnerSign ? (
                showPad ? (
                  <SignaturePad onSave={handleOwnerSign} />
                ) : (
                  <button
                    onClick={() => setShowPad(true)}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#fbbe30] rounded-xl text-[13px] font-bold text-slate-900 active:scale-[0.98]"
                  >
                    <PenLine className="w-4 h-4" /> 点击签名确认
                  </button>
                )
              ) : (
                <div className="py-3 bg-slate-50 rounded-xl text-center text-[12px] text-slate-400">等待宠主签署</div>
              )}
            </div>
          </div>
        )}

        {/* PDF 下载 */}
        {isCompleted && (
          <div className="bg-white rounded-2xl p-4 border border-slate-100">
            <p className="text-[12px] font-bold text-slate-500 mb-3">签署完成的协议</p>
            {generating ? (
              <div className="flex items-center justify-center gap-2 py-4">
                <LoaderCircle className="w-5 h-5 text-[#fbbe30] animate-spin" />
                <p className="text-[13px] text-slate-500">正在生成 PDF…</p>
              </div>
            ) : pdfUrl ? (
              <a
                href={pdfUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 p-3 bg-[#fbbe30]/10 border border-[#fbbe30]/30 rounded-xl active:scale-[0.98]"
              >
                <Download className="w-4 h-4 text-[#b8900a] shrink-0" />
                <p className="text-[13px] font-bold text-[#b8900a]">查看 / 下载协议 PDF</p>
              </a>
            ) : (
              <button
                onClick={async () => {
                  if (!appl) return;
                  setGenerating(true);
                  const a = appl.agreement as AdoptionAgreement;
                  const url = await generatePdf(appl, a, appl.user?.nickname ?? '领养人', appl.pet.user.nickname ?? '宠物主');
                  setPdfUrl(url);
                  setGenerating(false);
                }}
                className="w-full flex items-center justify-center gap-2 py-3 bg-[#fbbe30] rounded-xl text-[13px] font-bold text-slate-900 active:scale-[0.98]"
              >
                <Download className="w-4 h-4" /> 生成 PDF
              </button>
            )}

            {/* 双方签名预览 */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] text-slate-400 mb-1.5">领养人签名</p>
                {(appl.agreement as AdoptionAgreement)?.adopterSignature
                  ? <img src={(appl.agreement as AdoptionAgreement).adopterSignature!} className="h-14 object-contain border border-slate-100 rounded-lg px-1.5 w-full" />
                  : <div className="h-14 bg-slate-50 rounded-lg" />}
              </div>
              <div>
                <p className="text-[11px] text-slate-400 mb-1.5">宠物主签名</p>
                {(appl.agreement as AdoptionAgreement)?.ownerSignature
                  ? <img src={(appl.agreement as AdoptionAgreement).ownerSignature!} className="h-14 object-contain border border-slate-100 rounded-lg px-1.5 w-full" />
                  : <div className="h-14 bg-slate-50 rounded-lg" />}
              </div>
            </div>
          </div>
        )}

      </main>

      {toastNode}
      {signing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
          <LoaderCircle className="w-8 h-8 text-[#fbbe30] animate-spin" />
        </div>
      )}
    </div>
  );
}
