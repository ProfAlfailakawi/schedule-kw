import React,{Suspense,lazy,useEffect,useMemo,useRef,useState}from"react";
import HealthGlance from "./HealthGlance";
import{ArrowLeft,BookOpen,CalendarClock,CalendarDays,CheckCircle2,ChevronDown,DoorOpen,GraduationCap,ShieldAlert,Sparkles,TrendingDown,TrendingUp,UsersRound}from"lucide-react";
import{Notice,PrimaryButton}from"./ui";
import InstallApp from"./InstallApp";
import GetAppSheet from"./GetAppSheet";
import MiniRing from"./MiniRing";
import{Counted,useMotionScope}from"./dna";
import TermForecast from"./TermForecast";
import DeanHallPulseCard from"./hallPulse/DeanHallPulseCard";
import CampusLiveCard from"./campusLive/CampusLiveCard";
import{SCHEDULE_DAY_END,SCHEDULE_DAY_SPAN,SCHEDULE_DAY_START, formatCompactDurationArabic, scheduleClockForDisplay }from"../utils/scheduleTime";
import { AR, countOf, nounFor } from "../utils/arabicCount";
import { readSharedScope, useSharedScope } from "../utils/sharedScope";
import { singleDepartmentOf } from "../utils/scopeContext";
import type { TermFilmScope } from "./TermFilm";
import { openInApp, pulseFocusHref, type PulseFocus } from "../utils/pulseLink";
import { openingAllowed, openingDay, openingMode, openingReplayMode, readOpeningOff, readOpeningSeen, writeOpeningSeen, type OpeningMode } from "../utils/dayOpening";
import DayOpeningReplay from "./DayOpeningReplay";
import { kuwaitNow, kuwaitSun, skyAfterHours, skyAfterHoursOrb, skyCollisions, skyDawn, skyFace, skyFirstHour, skyIsNight, skySentence, skySunHeight } from "../utils/dayScreen";
import { homeMoment, markSealSeen, readSealSeen, sealMomentDue, sealMomentKey, sealMomentMode, type ApprovalSeal, type SealMomentMode } from "../utils/approvalSeal";
import type { DeptFingerprintBrief } from "./DeptFingerprint";

/* «البصمة باب للنبض»: لمن يفتح شاشة الجدول وحده (canManageSchedule = بوابة الجدول نفسها). */
const openPulse=(focus:PulseFocus)=>openInApp(pulseFocusHref(focus));
/* فيلم الفصل يُحمَّل حين يُحتاج فقط: اللوحة في الحمولة الأولى، والفيلم ليس فيها. */
const TermFilmCard=lazy(()=>import("./TermFilm").then(module=>({default:module.TermFilmCard})));
const DayOpening=lazy(()=>import("./DayOpening"));
const ApprovalSealMoment=lazy(()=>import("./ApprovalSeal"));
const DeptFingerprintCard=lazy(()=>import("./DeptFingerprint").then(module=>({default:module.DeptFingerprintCard})));

interface DashboardProps{user:any;scopes:any[];canManageSchedule?:boolean;onNavigate?:(view:string)=>void;searchView?:string;reportView?:string;roleId?:string;
 /** أين تُعالَج أو تُرى موانعُ الاعتماد لهذه الصفة: ورشةُ الجدول، أو تغييراتُ الجدول، أو تقريرُ العميد. */
 blockersView?:string;
 /** الجولة التعريفية مفتوحة: الافتتاحية تنتظر فلا تتراكب طبقتان. */
 openingHold?:boolean}
/**
 * الساعةُ التي تقرؤها الرئيسية: تدقّ عند رأس كل دقيقة، وحين تعود الصفحة إلى الواجهة (تطبيقٌ بقي مفتوحاً في
 * الخلفية حتى الصباح). بلاها تبقى «سماء اليوم» على آخر رسمة: لا تنتقل إلى الليل عند الثامنة مساءً ولا إلى
 * النهار عند الثامنة صباحاً، ولا تمشي شمسها.
 */
function useMinuteClock(){
 const[now,setNow]=useState(()=>new Date());
 useEffect(()=>{
  let timer=0;
  /* والصفحة مخفية لا يُرسم شيء: wake يلحق الوقت عند العودة. */
  const arm=()=>{timer=window.setTimeout(()=>{if(document.visibilityState!=="hidden")setNow(new Date());arm();},60_000-(Date.now()%60_000)+50);};
  const wake=()=>{if(document.visibilityState!=="hidden"){setNow(new Date());window.clearTimeout(timer);arm();}};
  arm();
  document.addEventListener("visibilitychange",wake);
  window.addEventListener("pageshow",wake);
  return()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",wake);window.removeEventListener("pageshow",wake);};
 },[]);
 return now;
}
/** «25 دقيقة» / «ساعة و10 دقائق» — مدةُ الانتظار حتى المحاضرة التالية بعربيةٍ تُقرأ. */
function nextUpWait(mins:number){
 const m=Math.max(0,Math.round(mins));
 if(m<1)return "لحظات";
 if(m<60)return countOf(m,AR.minute);
 const h=Math.floor(m/60),r=m%60;
 return r?`${countOf(h,AR.hour)} و${countOf(r,AR.minute)}`:countOf(h,AR.hour);
}
import DuoStand from "./DuoStand";
interface DashboardData{
 /** لمن لا يفتح ورشة الجدول: موانعُ الاعتماد في نطاقه بقاعدتها الواحدة؛ null = لم تُفحص. */
 approvalBlockers?:{conflicts:number;departments:string[];finalOnly?:boolean}|null;
 history?:Array<{termId:number;termName:string;schedules:number;rooms:number;instructors:number}>;previous?:{termId:number;termName:string;schedules:number;rooms:number;instructors:number}|null;metrics:{courses:number;schedules:number;terms:number;instructors:number};latestTermId?:number;latestTermName:string;home?:HomeTerm;dayName:string;weekend?:boolean;
 /** يوم الكويت التالي (سماء الليل): أول محاضرةٍ فيه من نطاق القارئ، أو null؛ وفي الجمعة والسبت لا محاضرات. */
 tomorrow?:{weekend:boolean;count:number;first:{startTime:string;endTime:string;courseCode:string;courseName:string}|null};
 dashboardTotal:number;today:Array<{id:number;instructorName:string;courseCode:string;courseName:string;startTime:string;endTime:string;roomCode:string;roomHall:string}>;workspace?:{mode:"admin"|"personal"|"scope";activeSchedules:number;uniqueRooms:number;uniqueInstructors:number;roomOccupancyPeak:number;peakOccupiedRooms:number;weekdayLoad:Array<{key:string;label:string;count:number}>;busiestHours:Array<{hour:string;count:number}>;busiestRooms:Array<{room:string;count:number}>;scopeCount:number;linkedInstructorName:string;
 personalNext?:{dayName:string;startTime:string;courseCode:string;courseName:string}|null;
 personalToday:Array<{id:number;courseCode:string;courseName:string;startTime:string;endTime:string;roomCode?:string;roomHall?:string}>}}
/** أيُّ فصلٍ تعرضه اللوحة ولماذا (src/utils/homeTerm.ts). */
interface HomeTerm{termId:number;defaultTermId:number;defaultTermName:string;currentTermId:number;explicit:boolean;fallback:boolean;empty:boolean;awaitingApproval:boolean;upcoming:{termId:number;termName:string}|null}
interface DecisionItem{severity?:string;level?:string;title?:string;label?:string;detail?:string;description?:string;message?:string}

/** Minutes past midnight, as a clock a person reads. */
const clockOf=(minutes:number)=>scheduleClockForDisplay(`${String(Math.floor(minutes/60)).padStart(2,"0")}:${String(Math.floor(minutes%60)).padStart(2,"0")}`);
const num=(value:number|undefined)=>Number(value||0).toLocaleString("ar-KW-u-nu-latn");
const minutesOf=(value:string)=>{const[h,m]=String(value||"0:0").split(":").map(Number);return(h||0)*60+(m||0)};
const spot=(minutes:number)=>`${Math.min(100,Math.max(0,((minutes-SCHEDULE_DAY_START)/SCHEDULE_DAY_SPAN)*100))}%`;
const laneWidth=(start:number,end:number)=>`${Math.max(2,(Math.min(SCHEDULE_DAY_END,end)-Math.max(SCHEDULE_DAY_START,start))/SCHEDULE_DAY_SPAN*100)}%`;
const percent=(value:unknown)=>Math.min(100,Math.max(0,Math.round(Number(value)||0)));
const decisionTitle=(item?:DecisionItem)=>item?.title||item?.label||"";
const decisionDetail=(item?:DecisionItem)=>item?.detail||item?.description||item?.message||"";
const decisionTone=(item?:DecisionItem)=>{
 const raw=String(item?.severity||item?.level||"info").toLowerCase();
 if(["critical","danger","error","high","blocker"].includes(raw))return"critical";
 if(["warning","warn","medium"].includes(raw))return"warning";
 return"info";
};
/** Single-letter day marks, the way a printed Arabic timetable labels its columns. */
const DAY_MARK:Record<string,string>={"الأحد":"ح","الاثنين":"ن","الإثنين":"ن","الثلاثاء":"ث","الأربعاء":"ر","الخميس":"خ"};
const dayMark=(label:string)=>DAY_MARK[String(label||"").trim()]||String(label||"").replace(/^ال/,"").slice(0,2);

/**
 * A number's direction, next to the number.
 *
 * "832 موعد" says how big the term is. "832 موعد ▲ 41 عن الفصل الماضي" says
 * which way the department is moving, which is the thing a coordinator is
 * actually deciding against. No arrow is drawn when nothing changed, and none
 * is drawn at all when there is no earlier term to compare with.
 */
function Delta({current,previous,invert=false}:{current:number;previous?:number|null;invert?:boolean}){
 if(previous==null||!Number.isFinite(previous))return null;
 const change=Number(current||0)-Number(previous||0);
 /* لا تغيير: لا علامة — «=» بجانب كل رقمٍ زحمةٌ لا تقول شيئاً (قاعدة إخفاء الفارغ). */
 if(!change)return null;
 // For most counts more is growth; for gaps and waste, less is the good news.
 const good=invert?change<0:change>0;
 return <span className={`delta ${good?"delta-up":"delta-down"}`} title={`عن الفصل الماضي: ${num(previous)}`}>
  <i aria-hidden="true">{change>0?<TrendingUp/>:<TrendingDown/>}</i>
  {num(Math.abs(change))}
 </span>;
}

/**
 * Four terms of one number, drawn small.
 *
 * A delta says what changed since last term; a line says whether the department
 * has been drifting that way for a year. Four points is the smallest number
 * that can show a direction rather than a jump, and small enough to sit inside
 * a tile without competing with the figure it belongs to.
 */
function Spark({series,label}:{series:number[];label:string}){
 if(series.length<2)return null;
 const max=Math.max(...series),min=Math.min(...series),span=Math.max(1,max-min);
 const points=series.map((value,index)=>{
  const x=(index/(series.length-1))*100;
  const y=28-((value-min)/span)*24-2;
  return `${x},${y}`;
 }).join(" ");
 const rising=series[series.length-1]>=series[0];
 return <svg className={`spark ${rising?"spark-up":"spark-down"}`} viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label={label}>
  <polyline points={points} fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round"/>
  <circle cx="100" cy={28-((series[series.length-1]-min)/span)*24-2} r="2.4" vectorEffect="non-scaling-stroke"/>
 </svg>;
}

export default function Dashboard({user,scopes,canManageSchedule=false,onNavigate,searchView,reportView,roleId,blockersView,openingHold=false}:DashboardProps){
 const[data,setData]=useState<DashboardData|null>(null),[overview,setOverview]=useState<any>(null),[living,setLiving]=useState<any>(null),[error,setError]=useState<string|null>(null),[attentionOpen,setAttentionOpen]=useState(false),[detailsOpen,setDetailsOpen]=useState(false);
 /**
  * ── لوحة البداية لا تُفرَّغ بسبب لوحة جانبية ────────────────────────────────
  *
  * Three requests: the dashboard itself, and two intelligence readings that
  * only enrich it. The code already treated the last two as optional — it
  * checked `results[1].ok` before using them — but `Promise.all` rejects the
  * moment ANY of the three fails at the network level, and the catch below
  * sets an error and returns nothing. So a hiccup on an enrichment panel
  * emptied the entire home screen: every figure zero, every list blank, an
  * error banner over the top — while `/api/dashboard` had answered perfectly.
  *
  * Each optional request now carries its own failure, which is the pattern
  * `Sections.tsx` already uses for `/api/degree-rules`. Only the request the
  * screen genuinely cannot render without can produce the error.
  *
  * The `alive` guard is the second half: three requests in flight while the
  * reader navigates away used to land on an unmounted screen.
  */
 /**
  * ── الثلاثة تنطلق معاً، والصفحة تعرف طولها من أول رسمة ──────────────────────
  *
  * The two enrichment reads used to *wait* for `/api/dashboard` to come back
  * before they were even sent. Nothing in them needs its answer — they are
  * three independent questions — so the reader was paying for the schedule's
  * round trip and the intelligence round trip end to end, one after the other.
  * Measured on the live service that was 204ms + 220ms of a page still deciding
  * how tall it is; against the real database, with the living cache cold, the
  * second leg is counted in seconds.
  *
  * They leave together now. `insightsPending` is the other half: it says «the
  * answer is on its way», which lets the bands those answers feed hold their
  * own space instead of appearing later and shoving the page down under
  * somebody's thumb. It is false the moment the reads settle — arrived or
  * failed — so a failed read still collapses to the old, honest empty state.
  */
 const[insightsPending,setInsightsPending]=useState(canManageSchedule);
 /**
  * ── الفصلُ الذي تعرضه اللوحة ─────────────────────────────────────────────────
  * ما اختاره القارئ بيده في أيّ شاشة (النطاق المشترك) يُحترم ويبقى؛ وبلا اختيارٍ
  * يقرّر الخادم: الجاري تشغيلياً، وإلا أحدثُ فصلٍ للقارئ فيه ما يُرى. والقراءتان
  * الثقيلتان تحملان `home=1` فتحلّلان الفصلَ نفسه — وتنطلق الثلاث معاً كما كانت.
  */
 const[termRequest,setTermRequest]=useState(()=>readSharedScope().termId||0);
 const termScope=useSharedScope(scope=>setTermRequest(scope.termId||0));
 /* الساعة ويومُ الكويت قبل القراءة: «اليوم» في اللوحة يومُ الكويت الذي قُرئت له (dataDay). */
 const now=useMinuteClock();
 const kuwait=kuwaitNow(now);
 const[dataDay,setDataDay]=useState("");
 const openTerm=(termId:number)=>{if(!termId)return;termScope.pick({termId});setTermRequest(termId);};
 useEffect(()=>{let alive=true;
  /* فصلٌ آخر: لا يبقى من قراءات الفصل السابق شيء — لا اسمُه ولا تعارضاته ولا
     جاهزيته — فلا يُنسب رقمٌ إلى غير فصله أيّاً كان الجوابُ الذي يصل أولاً. */
  setData(null);setOverview(null);setLiving(null);setError(null);setDataDay("");
  const askedDay=kuwaitNow().day;
  const termQuery=termRequest?`termId=${termRequest}`:"",homeQuery=termQuery?`home=1&${termQuery}`:"home=1";
  const optional=async(url:string)=>{
   try{const response=await fetch(url);if(!response.ok)return null;return await response.json();}
   catch{return null;}
  };
  const enrichment=canManageSchedule
   ?Promise.all([optional(`/api/intelligence/overview?${homeQuery}`),optional(`/api/intelligence/living?${homeQuery}`)])
   :null;
  setInsightsPending(Boolean(enrichment));
  (async()=>{
   try{
    const main=await fetch(`/api/dashboard${termQuery?`?${termQuery}`:""}`);
    const d=await main.json();
    if(!main.ok)throw new Error(d.error||"تعذر تحميل اللوحة");
    if(!alive)return;
    setData(d);setDataDay(askedDay);
   }catch(e:any){if(alive)setError(e.message)}
  })();
  (async()=>{
   if(!enrichment)return;
   const [pd,ld]=await enrichment;
   if(!alive)return;
   setOverview(pd);
   setLiving(ld);
   setInsightsPending(false);
  })();
  return()=>{alive=false;};},[canManageSchedule,termRequest]);
 /* بعد منتصف ليل الكويت (والصفحة مفتوحة أو عائدةٌ من الخلفية) تكون صفوف «اليوم» صفوفَ الأمس: تُعاد قراءة
    /api/dashboard بصمت — بلا setData(null) فلا يومض الهيكل — ويبقى القديم حتى يصل الجديد، ويُعاد كل دقيقة إن تعثّر. */
 const termNow=useRef(termRequest);termNow.current=termRequest;
 const dayRefetch=useRef(false);
 useEffect(()=>{
  if(!dataDay||dataDay===kuwait.day||dayRefetch.current)return;
  dayRefetch.current=true;
  const day=kuwait.day,term=termRequest;
  fetch(`/api/dashboard${term?`?termId=${term}`:""}`)
   .then(r=>r.ok?r.json():null)
   .then(d=>{if(d&&termNow.current===term){setData(d);setDataDay(day);}})
   .catch(()=>{})
   .finally(()=>{dayRefetch.current=false;});
 },[dataDay,kuwait.day,kuwait.minute,termRequest]);

 const power=Boolean(user?.IsAdminUser||user?.SystemUserId===1),ws=data?.workspace;
 const maxDay=useMemo(()=>Math.max(1,...(ws?.weekdayLoad||[]).map(x=>x.count)),[ws]);
 const home=data?.home,termEmpty=Boolean(home?.empty);
 /* فصلٌ لا صفَّ فيه يُرى لا يُقال عنه «الجدول سليم»، ولا تُرسم له أرقامُ يومٍ وأسبوعٍ من صفر. */
 /* من لا يفتح ورشة الجدول لا يصله نبضُ مركز الذكاء: موانعُه من /api/dashboard بقاعدة العدّ نفسها. */
 const blockers=data?.approvalBlockers;
 const blockerPlaces=blockers?.departments||[];
 const blockerItems:DecisionItem[]=blockers?.conflicts?[{severity:"critical",title:countOf(blockers.conflicts,AR.approvalBlocker),
  detail:blockerPlaces.length&&!singleDepartmentOf(scopes,0,false)
   ?`حجز مزدوج في ${blockerPlaces.slice(0,2).join(" و")}${blockerPlaces.length>2?` و${countOf(blockerPlaces.length-2,AR.department)} غيرها`:""}.`
   :"حجز مزدوج يجب معالجته قبل الاعتماد."}]:[];
 /* «الجدول سليم» بعد فحصٍ وصل جوابُه فقط: قبله «نفحص الجدول»، وإن تعذّر قيل إنه لم يُفحص. */
 const checked=canManageSchedule?Boolean(living?.pulse||overview?.alerts):Boolean(blockers);
 const checking=!checked&&canManageSchedule&&insightsPending;
 const decisionSource:DecisionItem[]=termEmpty?[]:!canManageSchedule?blockerItems:living?.pulse
  ?(Array.isArray(living.pulse.items)?living.pulse.items:[])
  :(Array.isArray(overview?.alerts)?overview.alerts.filter((item:DecisionItem)=>decisionTitle(item)!=="الوضع مستقر"):[]);
 const attentionItems=decisionSource.filter(item=>Boolean(decisionTitle(item)));
 const decisions=attentionItems.slice(0,3);
 const primaryDecision=decisions[0];
 const decisionView=canManageSchedule?"schedules":blockersView;
 /* التحية والتاريخ بساعة الكويت ويومها، كالشريط، لا بمنطقة الجهاز. */
 const greeting=kuwait.minute<12*60?"صباح الخير":"مساء الخير";
 const dateLabel=new Intl.DateTimeFormat("ar-KW-u-nu-latn",{weekday:"long",day:"numeric",month:"long",timeZone:"Asia/Kuwait"}).format(now);
 const dateValue=kuwait.day;
 const decisionLevel=decisionTone(primaryDecision);
 const today=data?.today||[];
 /* أعمدة شريط اليوم تنمو من القاعدة مرّةً واحدة (مراقِبٌ واحد للشريط كلّه). */
 const dayScope=useMotionScope<HTMLDivElement>({playKey:"dashboard:daybar",enabled:today.length>0,goMs:1300});
 /* دقيقةُ الكويت لا دقيقةُ الجهاز: صفوف «اليوم» يومُ الكويت، فالمحاضرة الجارية والتالية والشريط يقرأون ساعتها. */
 const nowMinutes=kuwait.minute;
 const nowVisible=nowMinutes>=SCHEDULE_DAY_START&&nowMinutes<=SCHEDULE_DAY_END;
 /* سماء اليوم: ساعاتُ تعارض القاعات (محاضرتان في القاعة نفسها في الوقت نفسه). */
 const skyCollisionHours=useMemo(()=>skyCollisions(today),[today]);
 /* شروق اليوم وغروبه: يُعاد حسابهما إذا تغيّر اليوم (بعد منتصف الليل) والصفحة مفتوحة. */
 const skyDay=kuwait.day;
 const skySun=useMemo(()=>kuwaitSun(skyDay),[skyDay]);
 /* وجهُ السماء: نهار 08:00–19:59، وليلٌ بعده يختم اليوم ويقول الغد، وما قبل الفجر يقود إلى أول محاضرة.
    الليل يُرسم ولو خلا اليوم أو كان عطلة، لأن خبره الغد؛ أما النهار وما قبل الفجر فيومٌ خالٍ يبقى سطراً واحداً. */
 const skyFaceNow=skyFace(nowMinutes);
 const skyShown=today.length>0||skyFaceNow==="night";
 const skyOrb=skyAfterHoursOrb(nowMinutes,skySun);
 const skyFirst=skyFaceNow==="predawn"?skyFirstHour(today):null;
 const currentLecture=useMemo(()=>today.find(row=>minutesOf(row.startTime)<=nowMinutes&&minutesOf(row.endTime)>nowMinutes)||null,[today,nowMinutes]);
 const nextUp=useMemo(()=>currentLecture||today.find(row=>minutesOf(row.startTime)>=nowMinutes)||null,[today,currentLecture,nowMinutes]);
 /* المستخدم العادي المرتبط باسمه في الهيئة: البطاقة الأولى محاضرتُه هو لا محاضرةُ القسم، وإن خلا يومُه قيل ذلك مع أول ما بعده. */
 const own=useMemo(()=>{
  const workspace=data?.workspace;
  if(roleId!=="standard"||workspace?.mode!=="personal"||!workspace.linkedInstructorName)return null;
  const rows=data?.weekend?[]:workspace.personalToday||[];
  const row=rows.find(item=>minutesOf(item.endTime)>nowMinutes)||null;
  const next=workspace.personalNext||null;
  if(row){
   const running=minutesOf(row.startTime)<=nowMinutes;
   const room=[row.roomCode,row.roomHall].map(part=>String(part||"").trim()).filter(Boolean).join(" / ");
   return {label:running?"محاضرتك الآن · حتى":`محاضرتك بعد ${nextUpWait(minutesOf(row.startTime)-nowMinutes)} ·`,clock:scheduleClockForDisplay(running?row.endTime:row.startTime),title:row.courseName||row.courseCode,room};
  }
  if(next)return {label:`${rows.length?"انتهت محاضراتك اليوم":"لا محاضرات لك اليوم"} · التالية ${next.dayName}`,clock:scheduleClockForDisplay(next.startTime),title:next.courseName||next.courseCode,room:""};
  return {label:data?.latestTermName||"هذا الفصل",clock:"",title:"لا محاضرات مسندة إليك في هذا الفصل",room:""};
 },[data,roleId,nowMinutes]);
 /**
  * The ribbon's rows are known before its numbers are.
  *
  * Its three factors are a fixed list and the fourth follows the workspace,
  * which arrives with the schedule itself — so the section can be drawn at its
  * true height straight away and simply fill in. That is 207px that no longer
  * lands in the middle of the page a round trip late. `value:null` is «not read
  * yet», never «zero»: the track stays empty and the figure reads «—» rather
  * than asserting a measurement nobody has taken. The bars then run to their
  * real width on the 600ms transition the stylesheet already gives them.
  */
 const healthReading=living?.health;
 const healthAwaiting=canManageSchedule&&insightsPending&&!healthReading;
 const healthLines:Array<{label:string;value:number|null}>=(healthReading||healthAwaiting)?[{
  label:"جودة",value:healthReading?percent(healthReading.quality):null
 },{
  label:"مرونة",value:healthReading?percent(healthReading.resilience):null
 },{
  label:"عدالة",value:healthReading?percent(healthReading.fairness):null
 },...(ws?[{label:"إشغال",value:percent(ws.roomOccupancyPeak)}]:[])]:[];
 // The ordered readiness strip: the five figures a coordinator actually decides
 // against — today's load, live conflicts, room pressure, wasted gap, readiness —
 // gathered into one quiet row instead of a wall of competing tiles. A single
 // warning colour is reserved for a real conflict count; every other figure is ink.
 const criticalCount=canManageSchedule?decisionSource.filter(item=>decisionTone(item)==="critical").length:null;
 /**
  * The last two figures come from the enrichment reads, and the strip is a
  * grid: adding two tiles late does not merely change numbers, it can add a
  * whole row and push everything under it down mid-scroll. While the reads are
  * in flight the tiles are already there holding «—»; if a read fails they drop
  * out exactly as they always did.
  */
 const signals:Array<{key:string;label:string;value:string;tone?:"danger";awaiting?:boolean;ring?:number;count?:number}>=[
  {key:"today",label:"محاضرات اليوم",value:num(today.length),count:today.length},
  /* الصفر لا يُعرض لوحةً: «الجدول سليم» تقوله بطاقةُ القرار فوقها. */
  criticalCount?{key:"conflicts",label:"تعارضات حرجة",value:num(criticalCount),tone:"danger",count:criticalCount}:null,
  ws?.peakOccupiedRooms?{key:"rooms",label:"قاعات مشغولة",value:num(ws.peakOccupiedRooms),count:ws.peakOccupiedRooms}:null,
  overview?.metrics?.avgInstructorGap!=null
   ?{key:"gap",label:"متوسط الفراغ",value:formatCompactDurationArabic(overview.metrics.avgInstructorGap)}
   :insightsPending?{key:"gap",label:"متوسط الفراغ",value:"—",awaiting:true}:null,
  living?.health
   ?{key:"ready",label:"الجاهزية",value:`${num(percent(living.health.quality))}%`,ring:percent(living.health.quality)}
   :insightsPending?{key:"ready",label:"الجاهزية",value:"—",awaiting:true}:null,
 ].filter(Boolean) as Array<{key:string;label:string;value:string;tone?:"danger";awaiting?:boolean;ring?:number;count?:number}>;
 /**
  * ── فيلم الفصل (FR-DSH-031) ────────────────────────────────────────────────
  * لرئيس لجنة الجدول ورئيس القسم نسخةُ قسمه، وللعميد ومساعده نسخةُ كليته. تظهر
  * البطاقة متى كان للفصل جدول — قبل الاعتماد النهائي «حتى الآن»، وبعده نهائية.
  * الأستاذ وصفات التسجيل والمرشد لا يرونها.
  */
 const filmScope=useMemo<TermFilmScope|null>(()=>{
  const termId=Number(home?.termId||data?.latestTermId||0);
  if(!termId||termEmpty)return null;
  const role=String(user?.Role||"");
  if(role==="dean"||role==="viceDean"){
   const collegeId=Number((scopes||[]).find((row:any)=>Number(row?.AdCollegeId))?.AdCollegeId||0);
   return collegeId?{version:"dean",collegeId,termId}:null;
  }
  const chair=role==="committeeChair"||role==="departmentHead"||((!role||role==="standard")&&canManageSchedule);
  if(!chair)return null;
  const only=singleDepartmentOf(scopes,0,false);
  const row=only?(scopes||[]).find((item:any)=>Number(item?.AdSectionId)===only):null;
  const shared=readSharedScope();
  const collegeId=Number(row?.AdCollegeId||shared.collegeId||0),sectionId=Number(only||shared.sectionId||0);
  return collegeId&&sectionId?{version:"dept",collegeId,sectionId,termId}:null;
 },[home?.termId,data?.latestTermId,termEmpty,user?.Role,scopes,canManageSchedule]);
 /* ختم الاعتماد (FR-DSH-037): البصمة المختصرة لقسم اللوحة — هل اعتمد التسجيل جدوله ومتى. تُقرأ مرةً
    وتُعطى لبطاقة البصمة نفسها، ولا تنتظرها الافتتاحية أكثر من لحظة. */
 const sealScopeKey=filmScope?.version==="dept"&&filmScope.sectionId?`${filmScope.collegeId}:${filmScope.sectionId}:${filmScope.termId}`:"";
 const[sealBrief,setSealBrief]=useState<{key:string;brief:DeptFingerprintBrief|null}|null>(null);
 const[sealWaited,setSealWaited]=useState("");
 useEffect(()=>{
  if(!sealScopeKey)return;
  let alive=true;
  const[collegeId,sectionId,termId]=sealScopeKey.split(":");
  const query=new URLSearchParams({collegeId,sectionId,termId,brief:"1"});
  fetch(`/api/dept-fingerprint?${query}`).then(r=>r.ok?r.json():{available:false}).catch(()=>null)
   .then(body=>{if(alive)setSealBrief({key:sealScopeKey,brief:body});});
  const timer=window.setTimeout(()=>{if(alive)setSealWaited(sealScopeKey);},1800);
  return()=>{alive=false;window.clearTimeout(timer);};
 },[sealScopeKey]);
 const sealRead=sealBrief?.key===sealScopeKey?sealBrief.brief:undefined;
 const sealReady=!sealScopeKey||sealRead!==undefined||sealWaited===sealScopeKey;
 const[sealMoment,setSealMoment]=useState<{seal:ApprovalSeal;mode:Exclude<SealMomentMode,"none">}|null>(null);
 /* افتتاحية اليوم (FR-DSH-036): أول دخولٍ كل يوم لكل حسابٍ على هذا الجهاز، لمن يرى نبض القاعات وحده.
    تُقرَّر مرةً حين تصل اللوحة، ولا تؤخّر شيئاً: رسمُها يُحمَّل كسولاً بعد أن تُرسم اللوحة. */
 const[opening,setOpening]=useState<OpeningMode>("none"),[openingReplay,setOpeningReplay]=useState(false);
 /* «شاهدها» و«وضع الشاشة» (FR-DSH-038): لمن تظهر له الافتتاحية وحده، ولو رآها اليوم أو أوقفها. */
 const openingFor=openingAllowed({roleId:roleId||String(user?.Role||""),canManageSchedule})&&Boolean(Number(user?.SystemUserId||0));
 const replayOpening=()=>{
  let reduced=false;try{reduced=Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);}catch{/* لا شيء */}
  const mode=openingReplayMode({allowed:openingFor,lectures:data?.home?.empty?0:(data?.today||[]).length,weekend:Boolean(data?.weekend),reducedMotion:reduced});
  if(mode!=="none"){setOpeningReplay(true);setOpening(mode);}
 };
 const canReplayOpening=openingFor&&Boolean(data)&&!data?.weekend&&!data?.home?.empty&&(data?.today||[]).length>0;
 const openingControl=openingFor?<DayOpeningReplay onReplay={canReplayOpening?replayOpening:undefined} onScreen={onNavigate?()=>onNavigate("dayScreen"):undefined}/>:null;
 const openingAsked=useRef(false),openingHeld=useRef(false),openingShown=useRef(false);
 useEffect(()=>{
  if(openingHold)openingHeld.current=true;
  if(openingAsked.current||!data||openingHold||!sealReady)return;
  openingAsked.current=true;
  const userId=Number(user?.SystemUserId||0),day=openingDay(new Date());
  /* يومٌ بدأ بالجولة التعريفية يكفيه ما رأى: لا افتتاحية بعدها. */
  if(openingHeld.current){if(userId)writeOpeningSeen(userId,day);return;}
  const media=(query:string)=>{try{return Boolean(window.matchMedia?.(query).matches);}catch{return false;}};
  const mode=openingMode({
   allowed:Boolean(userId)&&openingAllowed({roleId:roleId||String(user?.Role||""),canManageSchedule}),
   off:readOpeningOff(),seenDay:readOpeningSeen(userId),today:day,
   lectures:data.home?.empty?0:(data.today||[]).length,weekend:Boolean(data.weekend),
   print:media("print"),reducedMotion:media("(prefers-reduced-motion: reduce)"),
  });
  /* ختم الاعتماد قبل الافتتاحية: إن حانا معاً فاز الختم ذلك اليوم، ولا تُكدَّس لحظتان في تحميلٍ واحد. */
  const seal=sealRead?.seal||null;
  const sealKey=seal?sealMomentKey({viewer:userId,collegeId:filmScope?.collegeId||0,sectionId:filmScope?.sectionId||0,termId:filmScope?.termId||0,acceptedAt:seal.acceptedAt}):"";
  const sealMode=sealMomentMode(sealMomentDue({allowed:Boolean(userId&&sealScopeKey),seal,key:sealKey,seen:readSealSeen(),print:media("print")}),media("(prefers-reduced-motion: reduce)"));
  const pick=homeMoment({seal:sealMode,opening:mode});
  if(pick.seal!=="none"&&seal){markSealSeen(sealKey);setSealMoment({seal,mode:pick.seal});}
  if(pick.skipOpeningToday)writeOpeningSeen(userId,day);
  if(pick.opening!=="none"){openingShown.current=true;writeOpeningSeen(userId,day);setOpening(pick.opening);}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[data,openingHold,sealReady]);
 /* ختمٌ وصل بعد مهلة الانتظار (1.8 ث): قُرِّرت الافتتاحية بلا ختم. إن لم تُعرض افتتاحيةٌ الآن ظهر الختم متأخراً،
    وإن عُرضت افتتاحيةٌ في هذا التحميل بقي الختم غير مرئيٍّ فيظهر في التحميل التالي — لا تُكدَّس لحظتان أبداً. */
 const lateSealDone=useRef("");
 useEffect(()=>{
  if(!openingAsked.current||openingShown.current||sealMoment||!sealRead?.seal||opening!=="none"||!sealScopeKey||lateSealDone.current===sealScopeKey)return;
  lateSealDone.current=sealScopeKey;
  const userId=Number(user?.SystemUserId||0);
  const media=(query:string)=>{try{return Boolean(window.matchMedia?.(query).matches);}catch{return false;}};
  const seal=sealRead.seal;
  const sealKey=sealMomentKey({viewer:userId,collegeId:filmScope?.collegeId||0,sectionId:filmScope?.sectionId||0,termId:filmScope?.termId||0,acceptedAt:seal.acceptedAt});
  const sealMode=sealMomentMode(sealMomentDue({allowed:Boolean(userId&&sealScopeKey),seal,key:sealKey,seen:readSealSeen(),print:media("print")}),media("(prefers-reduced-motion: reduce)"));
  if(sealMode!=="none"){markSealSeen(sealKey);setSealMoment({seal,mode:sealMode});}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[sealRead,opening,sealScopeKey]);
 /* رقمٌ وصل متأخراً بعد «—»: يظهر بتلاشٍ واحد، ولا يتكرّر مع التحديث. */
 const awaitedSignals=useRef(new Set<string>());
 signals.forEach(item=>{if(item.awaiting)awaitedSignals.current.add(item.key);});

 return <div className="content-stack dashboard-page command-deck visual-minimal schedule-atlas-home">
  <header className="deck-bar" aria-label="ملخص الحساب والنطاق الحالي">
   <span className="deck-avatar" aria-hidden="true">{user?.Name?.trim()?.charAt(0)||"م"}</span>
   <div className="deck-identity">
    <strong>{greeting}</strong>
    <small>{user?.Name}</small>
   </div>
   <time className="deck-chip" dateTime={dateValue}><CalendarDays aria-hidden="true"/>{dateLabel}</time>
   {data?.latestTermName?<span className="deck-chip"><GraduationCap aria-hidden="true"/>{data.latestTermName}</span>:null}
   {/* شارةٌ واحدة: من فتح فصلاً غير الافتراضي يُعطى طريقَ العودة أولاً، وإلا
       يُعرض عليه الفصلُ القادم قيد الإعداد. */}
   {home&&home.defaultTermId&&home.termId!==home.defaultTermId
    ?<button type="button" className="deck-chip deck-term-switch" data-guide-ignore="شارةُ فصلٍ في رأس الرئيسية تبدّل الفصلَ المعروض فقط ولا تمسّ البيانات" title={home.defaultTermName} aria-label={`العودة إلى ${home.defaultTermName}`} onClick={()=>openTerm(home.defaultTermId)}><span>العودة إلى</span><b>{home.defaultTermName}</b><ArrowLeft aria-hidden="true"/></button>
    :home?.upcoming&&home.upcoming.termId!==home.termId
     ?<button type="button" className="deck-chip deck-term-switch" data-guide-ignore="شارةُ فصلٍ في رأس الرئيسية تبدّل الفصلَ المعروض فقط ولا تمسّ البيانات" title={home.upcoming.termName} aria-label={`الفصل القادم قيد الإعداد: ${home.upcoming.termName} — افتحه`} onClick={()=>openTerm(home.upcoming!.termId)}><span>الفصل القادم قيد الإعداد</span><b>افتحه</b><ArrowLeft aria-hidden="true"/></button>
     :null}
   <span className="deck-live" role="status" aria-label="البيانات محدّثة"><i aria-hidden="true"/></span>
   {/* The install invitation lives here now — full the first time, a single
       icon every time after. */}
   <InstallApp />
   <GetAppSheet />
  </header>
  {opening!=="none"&&data?<Suspense fallback={null}><DayOpening mode={opening} today={today} dayLabel={dateLabel} replay={openingReplay} onDone={()=>{setOpening("none");setOpeningReplay(false);}}/></Suspense>:null}
  {sealMoment?<Suspense fallback={null}><ApprovalSealMoment seal={sealMoment.seal} mode={sealMoment.mode} onDone={()=>setSealMoment(null)}/></Suspense>:null}
  {user?.IsRootAdmin&&onNavigate?<HealthGlance onOpen={()=>onNavigate("health")}/>:null}

  {data&&!termEmpty?<DuoStand lectures={today} now={nowMinutes} weekend={Boolean(data.weekend)}/>:null}
  {error?<Notice>{error}</Notice>:null}

  {!data?<div className="dashboard-canvas-skeleton" role="status" aria-live="polite"><span className="sr-only">جاري تحميل لوحة القيادة</span><i/><i/><i/></div>:<>
   {/* «التالية بعد…» — سطرٌ واحد أعلى الرئيسية يقول ما يأتي اليوم، من صفوف اليوم نفسها.
       لا يظهر في العطلة (الصفوف حينها ليوم الأحد) ولا حين لا يبقى شيء اليوم. */}
   {!termEmpty&&own?<button type="button" className="deck-next-up" data-guide-ignore="سطرُ محاضرتك التالية يفتح الجدول فقط" onClick={()=>onNavigate?.(canManageSchedule?"schedules":searchView||"schedules")} aria-label={[own.label,own.clock,own.title,own.room&&`القاعة ${own.room}`].filter(Boolean).join(" ")}>
    <small>{own.label}{own.clock?<> <span dir="ltr">{own.clock}</span></>:null}{own.room?<> · القاعة <span dir="ltr">{own.room}</span></>:null}</small>
    <strong>{own.title}</strong>
    <ArrowLeft aria-hidden="true"/>
   </button>:!termEmpty&&!data.weekend&&nextUp?<button type="button" className="deck-next-up" data-guide-ignore="سطرُ المحاضرة التالية يفتح الجدول فقط" onClick={()=>onNavigate?.("schedules")} aria-label={currentLecture?`الجارية الآن: ${nextUp.courseName||nextUp.courseCode} حتى ${scheduleClockForDisplay(nextUp.endTime)}`:`التالية بعد ${nextUpWait(minutesOf(nextUp.startTime)-nowMinutes)}: ${nextUp.courseName||nextUp.courseCode}`}>
    <small>{currentLecture?<>الجارية الآن · حتى <span dir="ltr">{scheduleClockForDisplay(nextUp.endTime)}</span></>:<>التالية بعد {nextUpWait(minutesOf(nextUp.startTime)-nowMinutes)} · <span dir="ltr">{scheduleClockForDisplay(nextUp.startTime)}</span></>}</small>
    <strong>{nextUp.courseName||nextUp.courseCode}</strong>
    <ArrowLeft aria-hidden="true"/>
   </button>:null}
   {termEmpty?<section className="deck-decision level-info deck-term-empty" aria-labelledby="dashboard-primary-decision">
    <span className="deck-decision-mark"><CalendarDays aria-hidden="true"/></span>
    <div>
     <strong id="dashboard-primary-decision">{home?.awaitingApproval?"لم يُعتمد جدولُ هذا الفصل بعد":"لا مواعيد في هذا الفصل بعد"}</strong>
     <small>{home?.awaitingApproval?"تظهر هنا جداولُ الأقسام حين يعتمدها التسجيل.":`${data.latestTermName||"هذا الفصل"} — لا شيء يُعرض بعد.`}</small>
    </div>
   </section>:<section className={`deck-decision level-${!primaryDecision&&!checked&&!checking?"warning":decisionLevel}`} aria-labelledby="dashboard-primary-decision" aria-busy={checking||undefined} data-guide-blocker={/مانع|موانع|تعارض/.test(decisionTitle(primaryDecision)||"")?"true":undefined}>
    <span className="deck-decision-mark">{primaryDecision||!checked?<ShieldAlert aria-hidden="true"/>:<CheckCircle2 aria-hidden="true"/>}</span>
    <div>
     <strong id="dashboard-primary-decision">{decisionTitle(primaryDecision)||(checked?(blockers?.finalOnly?"الجداول المعتمدة سليمة":"الجدول سليم"):checking?"نفحص الجدول":"لم يُفحص الجدول الآن")}</strong>
     <small title={primaryDecision?decisionDetail(primaryDecision):undefined}>{primaryDecision?decisionDetail(primaryDecision):checked?(canManageSchedule?"لا توجد أمور تتطلب قراراً في القراءة الحالية.":(blockers?.finalOnly?"لا موانع فيما اعتمده التسجيل. ما لم يُعتمد بعد لا يظهر هنا.":"لا موانع اعتماد في نطاقك.")):checking?"لحظات وتظهر النتيجة.":"تعذّر فحص موانع الاعتماد. حدّث الصفحة لإعادة الفحص."}</small>
    </div>
    {attentionItems.length>1?<span className="deck-decision-count" dir="ltr" aria-label={`${num(attentionItems.length-1)} إضافية تستحق الانتباه`}>+{num(attentionItems.length-1)}</span>:null}
    {primaryDecision&&decisionView?<button type="button" data-guide-ignore="سهمُ بطاقة القرار يفتح صفحة المانع فقط ولا يغيّر شيئاً" aria-label={`${canManageSchedule?"معالجة":"عرض"}: ${decisionTitle(primaryDecision)}`} onClick={()=>onNavigate?.(decisionView)}><ArrowLeft aria-hidden="true"/></button>:null}
   </section>}

   {termEmpty?null:<section className={`deck-today${skyShown?"":" is-empty"}`} aria-labelledby="dashboard-today-title">
    <h2 className="sr-only" id="dashboard-today-title">مسار محاضرات اليوم</h2>
    <div className="deck-today-lead">
     <b aria-label={`${countOf(today.length, AR.lecture)} اليوم`}>{num(today.length)}</b>
     <span>اليوم</span>
     {nextUp?<em dir="ltr" title={currentLecture?`المحاضرة الجارية حتى ${scheduleClockForDisplay(nextUp.endTime)}`:`المحاضرة التالية تبدأ ${scheduleClockForDisplay(nextUp.startTime)}`} aria-label={currentLecture?`المحاضرة الجارية حتى ${scheduleClockForDisplay(nextUp.endTime)}`:`المحاضرة التالية تبدأ ${scheduleClockForDisplay(nextUp.startTime)}`}>{scheduleClockForDisplay(currentLecture?nextUp.endTime:nextUp.startTime)}</em>:null}
    </div>
    {/* سماء اليوم (التوقيع): الشريط سماءٌ تتلوّن من الفجر إلى الليل، والشمس في ساعتها، والتعارض شرارة،
        وفوقه جملةٌ واحدة بشكل اليوم. بعد الثامنة مساءً ليلٌ يختم اليوم ويقول أول الغد، وقبل الثامنة صباحاً
        فجرٌ يقود إلى أول محاضرة (data-face؛ الدقيقة بتوقيت الكويت). */}
    <div className="sky-wrap">
    {skyFaceNow!=="day"&&skyShown
     ?<p className="sky-sentence" data-face={skyFaceNow}>{skyAfterHours(skyFaceNow,nowMinutes,today,{weekend:Boolean(data?.weekend),tomorrow:data?.tomorrow})}</p>
     :today.length&&!data?.weekend?<p className="sky-sentence">{skySentence(today)}</p>:null}
    <div className="daybar sky-strip" data-face={skyFaceNow} data-night={skyFaceNow==="day"&&nowVisible&&skyIsNight(nowMinutes,skySun)?"true":undefined} style={{["--sun-x" as any]:skyOrb?`${skyOrb.x}%`:spot(nowMinutes),["--sun-y" as any]:String((skyOrb?skyOrb.y:skySunHeight(nowMinutes,skySun)).toFixed(3)),["--dawn" as any]:String(skyDawn(nowMinutes,skySun))}}>
     <div className="daybar-track" ref={dayScope.ref} {...dayScope.motionProps} role="img" aria-label={`${skyFaceNow==="night"?"سماء الليل — ":skyFaceNow==="predawn"?"سماء ما قبل الفجر — ":""}ضغط اليوم على ساعاته: ${
       Array.from({length:12},(_,k)=>8+k).map(h=>`${h} ${
         today.filter(r=>minutesOf(r.startTime)<(h+1)*60 && Math.max(minutesOf(r.startTime)+30,minutesOf(r.endTime))>h*60).length
       }`).join("، ")}`}>
      {/*
        ── شكل اليوم، لا مواضعه ──────────────────────────────────────────────
        Drawing every lecture as its own block is the wrong shape for this
        strip, and no amount of fixing changes that. Measured on the live
        board: 74 lectures, 73 of them landing on a pixel another block already
        occupied, the worst stack fourteen deep, codes printed over one another
        into strings that are not any course. Grouping them helped and still
        left slivers fighting for width.

        A five-hundred-pixel strip cannot show seventy-four positions. It can
        show a SHAPE — how heavy each hour is — and that is the question this
        strip is on the dashboard to answer: where is today busy. Twelve
        columns, one per teaching hour, each as tall as the hour is full.
        Nothing can overlap, because nothing shares a column.
      */}
      {Array.from({length:12},(_,k)=>8+k).map(hour=>{
       const from=hour*60,to=from+60;
       const count=today.filter(row=>{
        const s=minutesOf(row.startTime),e=Math.max(s+30,minutesOf(row.endTime));
        return s<to && e>from;
       }).length;
       const peak=Math.max(1,...Array.from({length:12},(_,j)=>today.filter(row=>{
        const s=minutesOf(row.startTime),e=Math.max(s+30,minutesOf(row.endTime));
        return s<(8+j+1)*60 && e>(8+j)*60;
       }).length));
       const live=nowVisible && nowMinutes>=from && nowMinutes<to;
       return <button
        key={hour}
        type="button"
        className={`daybar-hour${live?" now":""}${count?"":" empty"}${hour===skyFirst?" is-first":""}`}
        data-guide-ignore="مبنى ساعةٍ في «سماء اليوم» يفتح الجدول عند تلك الساعة فقط ولا يمسّ البيانات"
        style={{["--fill" as any]:`${Math.round((count/peak)*100)}%`}}
        title={count?`${clockOf(from)} — ${countOf(count, AR.lecture)}${skyCollisionHours.has(hour)?" — تعارض قاعة":""}`:`${clockOf(from)} — لا محاضرات`}
        aria-label={count?`${clockOf(from)} — ${countOf(count, AR.lecture)}${skyCollisionHours.has(hour)?" — تعارض قاعة":""}`:`${clockOf(from)} — لا محاضرات`}
        onClick={()=>onNavigate?.("schedules")}
       ><i aria-hidden="true"/><b>{count||""}</b>{skyCollisionHours.has(hour)?<s className="sky-collision" aria-hidden="true"/>:null}</button>;
      })}
      {skyOrb?<span className={`sky-sun${skyOrb.kind==="moon"?" is-moon":""}`} aria-hidden="true"/>
       :nowVisible&&!data?.weekend?<span className={`sky-sun${skyIsNight(nowMinutes,skySun)?" is-moon":""}`} aria-hidden="true"/>:null}
      {/* خارج النهار: نجومٌ خلف المباني، ووهجُ فجرٍ عند حافّة الثامنة صباحاً قبلها. */}
      {skyFaceNow!=="day"?<span className="sky-stars" aria-hidden="true"/>:null}
      {skyFaceNow==="predawn"?<span className="sky-glow" aria-hidden="true"/>:null}
     </div>
     <div className="daybar-scale" aria-hidden="true">
      {[8,11,14,17,20].map(hour=><span key={hour} style={{right:spot(hour*60)}}>{String(hour).padStart(2,"0")}</span>)}
     </div>
    </div>
    </div>
    {/* On a weekend the row below is Sunday's schedule, not today's — saying
     which day is being shown costs one line and prevents a reader from
     planning a Friday around Sunday's lectures. */}
    {/* في الليل يقول سطرُ السماء حالَ اليوم («اليوم عطلة»، «لا محاضرات اليوم») قبل الغد، فلا يتكرّر هنا. */}
    {skyFaceNow==="night"?null:data?.weekend?<p className="deck-clear deck-weekend"><CalendarDays aria-hidden="true"/>الجمعة والسبت عطلة — لا توجد محاضرات اليوم</p>
     :today.length?null:<p className="deck-clear"><CheckCircle2 aria-hidden="true"/>لا محاضرات</p>}
    <div className="deck-today-actions">
     {canManageSchedule?<PrimaryButton onClick={()=>onNavigate?.("schedules")}><CalendarDays aria-hidden="true"/>الجدول</PrimaryButton>:null}
     {reportView||searchView?<button type="button" className="editorial-text-action" onClick={()=>onNavigate?.((reportView||searchView) as string)}>التقارير<ArrowLeft aria-hidden="true"/></button>:null}
    </div>
   </section>}

   {!termEmpty&&signals.length>1?<section className="deck-signals" aria-label="مؤشرات الجاهزية">
    {signals.map(item=><article key={item.key} className={[item.tone?`signal-${item.tone}`:"",item.awaiting?"is-awaiting":"",!item.awaiting&&awaitedSignals.current.has(item.key)?"signal-arrived":""].filter(Boolean).join(" ")||undefined} aria-busy={item.awaiting||undefined}>
     {item.ring!=null?<div className="signal-ring-row"><MiniRing value={item.ring} size={60} label={item.label}>{item.value}</MiniRing></div>:<b>{item.count!=null?<Counted value={item.count} observe playKey={`dashboard:signal:${item.key}`} format={num}/>:item.value}</b>}
     <span>{item.label}</span>
    </article>)}
   </section>:null}

   {filmScope?<Suspense fallback={null}><TermFilmCard scope={filmScope} fingerprint={filmScope.version==="dept"}/></Suspense>:null}
   {/* بصمة القسم (FR-DSH-032): لأصحاب جدول القسم أنفسهم، ففيها قاعاته. */}
   {filmScope?.version==="dept"&&filmScope.sectionId?<Suspense fallback={null}><DeptFingerprintCard scope={{collegeId:filmScope.collegeId,sectionId:filmScope.sectionId,termId:filmScope.termId}} onOpenPulse={canManageSchedule?openPulse:undefined} external brief={sealRead}/></Suspense>:null}

   {decisions.length>1?<section className={`dashboard-insights dashboard-attention ${attentionOpen?"open":""}`} aria-labelledby="dashboard-attention-title">
    <button className="dashboard-insights-toggle" type="button" onClick={()=>setAttentionOpen(v=>!v)} aria-expanded={attentionOpen} aria-controls="dashboard-attention-list">
     <span><ShieldAlert aria-hidden="true"/><strong id="dashboard-attention-title">يحتاج انتباهك</strong><small className="dashboard-attention-summary">{num(attentionItems.length-1)} إضافية</small></span>
     <ChevronDown aria-hidden="true"/>
    </button>
    {attentionOpen?<div className="pulse-legacy-details" id="dashboard-attention-list">
     <div className="pulse-decisions dashboard-attention-list" role="list">
      {decisions.slice(1).map((item,index)=><article key={`${decisionTitle(item)}-${index}`} className={decisionTone(item)} role="listitem">
       <span aria-hidden="true">{index+2}</span>
       <div><strong>{decisionTitle(item)}</strong>{decisionDetail(item)?<p>{decisionDetail(item)}</p>:null}</div>
       {canManageSchedule?<button type="button" aria-label={`معالجة: ${decisionTitle(item)}`} onClick={()=>onNavigate?.("schedules")}><ArrowLeft aria-hidden="true"/></button>:<span aria-hidden="true"/>}
      </article>)}
     </div>
     {attentionItems.length>decisions.length?<button type="button" className="dashboard-attention-all" onClick={()=>onNavigate?.(canManageSchedule?"intelligence":"schedules")}>عرض الكل · {num(attentionItems.length)}<ArrowLeft aria-hidden="true"/></button>:null}
    </div>:null}
   </section>:null}


   {/* الحرم الحي: مباني محاضرات اليوم، والضغط على مبنى يفتح الجدول بالبحث السريع على رمزه. */}
   {termEmpty||roleId==="dean"||roleId==="viceDean"||power?null:openingControl}
   {termEmpty?null:<CampusLiveCard today={today} weekend={data?.weekend} canOpenSchedule={canManageSchedule} onNavigate={onNavigate}/>}

   {/* الإنذار المبكر مستقلٌّ عن فراغ الجدول: فصلُ تخطيطٍ استُورد طلبُه ولم تُبنَ شعبُه
       هو بالضبط حيث يقول «ينقص كذا شعبة». */}
   {canManageSchedule?<TermForecast scopes={scopes} isAdmin={power} fallbackTermId={home?.termId||data.latestTermId||0} onImport={()=>onNavigate?.("schedules")}/>:null}

   {!termEmpty&&healthLines.length?<section className={`deck-chart dashboard-health-ribbon${healthAwaiting?" is-awaiting":""}`} aria-labelledby="dashboard-health-title" aria-busy={healthAwaiting||undefined}>
    <header><CheckCircle2 aria-hidden="true"/><span id="dashboard-health-title">صحة الجدول</span></header>
    <div className="bar-rows dashboard-health-lines">
     {healthLines.map(item=><div key={item.label} className="dashboard-health-factor" data-tone={item.value==null?undefined:item.value<30?(item.label==="إشغال"?"calm":"bad"):item.value>=85?"good":"mid"} style={{["--v" as any]:item.value??0}} data-high={(item.value??0)>=80||undefined}>
      <span>{item.label}</span>
      <i role="progressbar" aria-label={`مؤشر ${item.label}`} aria-valuemin={0} aria-valuemax={100} {...(item.value==null?{}:{"aria-valuenow":item.value})} {...(item.value==null?{"aria-valuetext":"قيد القراءة"}:{})}><b style={{width:`${item.value??0}%`}} aria-hidden="true"/></i>
      <em>{item.value==null?"—":`${num(item.value)}%`}</em>
     </div>)}
    </div>
   </section>:null}

   {/* أرقامُ النطاق: ما كان صفراً لا يُعرض، ولا الصفُّ كلُّه إن خلا. */}
   {data.metrics.courses||data.metrics.schedules||data.metrics.instructors||ws?.uniqueRooms?<section className="deck-metrics" aria-label="أرقام النطاق">
    {data.metrics.courses?<article><BookOpen aria-hidden="true"/><b>{num(data.metrics.courses)}</b><span>{nounFor(data.metrics.courses, AR.course)}</span></article>:null}
    {data.metrics.schedules?<article>
     <CalendarDays aria-hidden="true"/>
     <b>{num(data.metrics.schedules)}<Delta current={data.metrics.schedules} previous={data.previous?.schedules}/></b>
     <span>موعد</span>
     <Spark series={(data.history||[]).map(x=>x.schedules)} label="مواعيد آخر أربعة فصول"/>
    </article>:null}
    {data.metrics.instructors?<article>
     <UsersRound aria-hidden="true"/>
     <b>{num(data.metrics.instructors)}<Delta current={data.metrics.instructors} previous={data.previous?.instructors}/></b>
     <span>أستاذ</span>
     <Spark series={(data.history||[]).map(x=>x.instructors)} label="أساتذة آخر أربعة فصول"/>
    </article>:null}
    {ws?.uniqueRooms?<article>
     <DoorOpen aria-hidden="true"/>
     <b>{num(ws.uniqueRooms)}<Delta current={ws.uniqueRooms} previous={data.previous?.rooms}/></b>
     <span>قاعة</span>
     <Spark series={(data.history||[]).map(x=>x.rooms)} label="قاعات آخر أربعة فصول"/>
    </article>:null}
   </section>:null}
   {/*
     The sparklines' own caption.
     Naming all four terms in one sentence produced a line longer than the row
     of cards it described and wrapped it onto a second line; the two ends of
     the range say the same thing and fit.
   */}
   {termEmpty?null:data.history&&data.history.length>1?<p className="deck-compare-note">
     <span>الخط يغطي</span>
     <b>{data.history[0]?.termName}</b>
     <i aria-hidden="true"><ArrowLeft /></i>
     <b>{data.history[data.history.length-1]?.termName}</b>
     <em>{countOf(data.history.length, AR.term)}</em>
   </p>:data.previous?.termName?<p className="deck-compare-note"><span>المقارنة مع</span><b>{data.previous.termName}</b></p>:null}

   {ws&&!termEmpty?<section className="deck-charts dashboard-workload-preview" aria-label="قراءة حمل الجدول">
    <article className="deck-chart dashboard-week-preview" aria-labelledby="dashboard-week-title">
     <header><CalendarClock aria-hidden="true"/><span id="dashboard-week-title">حمل الأسبوع</span></header>
     <div className="bar-columns" role="list" aria-label="عدد المواعيد في كل يوم">
      {ws.weekdayLoad.map(day=><div key={day.key} role="listitem" aria-label={`${day.label}: ${countOf(day.count, AR.appointment)}`} title={`${day.label}: ${num(day.count)}`}>
       <i style={{height:day.count?`${Math.max(6,Math.round(day.count/maxDay*100))}%`:"0%"}} aria-hidden="true"/>
       <b aria-hidden="true">{day.count?num(day.count):""}</b>
       <span aria-hidden="true">{dayMark(day.label)}</span>
      </div>)}
     </div>
    </article>

    {/* «ذروة الأوقات» و«أكثر القاعات استخداماً» انتقلتا إلى مركز الاستعلام (عدستا «الأوقات» و«نسبة الإشغال»). */}
   </section>:null}

   {(roleId==="dean"||roleId==="viceDean"||power)&&!termEmpty?openingControl:null}
   {/* نبض القاعات للعميدين: بطاقةٌ تُفتح عند الطلب، للقراءة فقط. */}
   {(roleId==="dean"||roleId==="viceDean")&&!termEmpty?<DeanHallPulseCard scopes={scopes} termId={home?.termId||data.latestTermId||0}/>
    /* «الحرم كله» لمسؤول النظام أيضاً (FR-SCH-100)، لا لرئيس القسم ولا للأستاذ. */
    :power&&!termEmpty?<DeanHallPulseCard admin scopes={scopes} termId={home?.termId||data.latestTermId||0}/>:null}
   {power&&ws&&!termEmpty?<section className={`dashboard-insights ${detailsOpen?"open":""}`}>
    <button className="dashboard-insights-toggle" type="button" onClick={()=>setDetailsOpen(v=>!v)} aria-expanded={detailsOpen}>
     <span><Sparkles aria-hidden="true"/><strong>تفاصيل</strong></span>
     <ChevronDown aria-hidden="true"/>
    </button>
    {detailsOpen?<div className="pulse-legacy-details">
     <div className="deck-facts">
      <div><small>النطاق</small><strong>{ws.mode==="admin"?"كل الأقسام":ws.mode==="personal"?(ws.linkedInstructorName||user.Name):countOf(scopes.length, AR.range)}</strong></div>
      <div><small>مواعيد فعّالة</small><strong>{num(ws.activeSchedules)}</strong></div>
      <div><small>أساتذة</small><strong>{num(ws.uniqueInstructors)}</strong></div>
      <div><small>ذروة الإشغال</small><strong>{num(ws.peakOccupiedRooms)} / {num(ws.uniqueRooms)}</strong></div>
     </div>
    </div>:null}
   </section>:null}
  </>}
 </div>
}
