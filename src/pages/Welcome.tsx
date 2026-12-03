import { useNavigate } from 'react-router-dom';

export default function Welcome() {
  const navigate = useNavigate();

  return (
    <div className="flex w-full flex-col h-full overflow-y-auto items-center justify-center text-center p-6 bg-[#fdfcf9]">
      <h1 className="text-slate-900 tracking-tight text-2xl font-bold leading-tight mb-8">
        每一个生命都值得<br/>被温柔以待
      </h1>
      
      <div className="grid grid-cols-2 gap-4 w-full mb-10 px-4">
        <div className="aspect-square rounded-2xl overflow-hidden bg-[#fbbe30]/10 border border-[#fbbe30]/20">
          <img alt="Golden retriever" className="w-full h-full object-cover" src="https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=300&h=300" />
        </div>
        <div className="aspect-square rounded-2xl overflow-hidden bg-[#fbbe30]/10 border border-[#fbbe30]/20">
          <img alt="White kitten" className="w-full h-full object-cover" src="https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=300&h=300" />
        </div>
        <div className="aspect-square rounded-2xl overflow-hidden bg-[#fbbe30]/10 border border-[#fbbe30]/20">
          <img alt="Small dog" className="w-full h-full object-cover" src="https://images.unsplash.com/photo-1537151608828-ea2b717dd252?auto=format&fit=crop&q=80&w=300&h=300" />
        </div>
        <div className="aspect-square rounded-2xl overflow-hidden bg-[#fbbe30]/10 border border-[#fbbe30]/20">
          <img alt="Gray cat" className="w-full h-full object-cover" src="https://images.unsplash.com/photo-1513360371669-4adf3dd7dff8?auto=format&fit=crop&q=80&w=300&h=300" />
        </div>
      </div>
      
      <p className="text-slate-600 text-sm font-normal leading-relaxed mb-10 max-w-[280px]">
        在领养中心，开启一段温暖的缘分，给TA一个永远的家
      </p>
      
      <button 
        onClick={() => navigate('/login')}
        className="bg-[#fbbe30] hover:bg-[#ebae20] text-slate-900 font-bold text-base py-3.5 px-12 rounded-full shadow-xl shadow-[#fbbe30]/20 transition-all active:scale-[0.98] w-full max-w-[280px]"
      >
        寻找我的伙伴
      </button>
    </div>
  );
}
