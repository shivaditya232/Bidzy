// What a page looks like while the server answers: the outline of its layout, with a slow floodlight
// sweeping across it. Shown instead of a blank screen when the database is slow.
//   kind: 'board' | 'host' | 'sheets' | 'cards'

// one grey shape; w/h are Tailwind classes
export function Skel({ className='' }){
    return <span className={`bz-skel block rounded-xl ${className}`} aria-hidden="true" />
}

// a grid of card outlines (lobby rooms, past rounds)
export function SkelCards({ count=3, className='h-[230px]' }){
    return (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4" aria-hidden="true">
            {Array.from({length:count},(_,i)=><Skel key={i} className={`rounded-[22px] ${className}`} />)}
        </div>
    )
}

function Header({ pills=4 }){
    return (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-center gap-3.5">
                <span className="font-num text-[22px] font-black tracking-[.06em] text-fg/80">BIDZY</span>
                <Skel className="h-6 w-16 rounded-full" />
                <Skel className="h-4 w-28" />
            </div>
            <div className="flex gap-1.5">
                {Array.from({length:pills},(_,i)=><Skel key={i} className="h-[46px] w-[74px]" />)}
            </div>
        </div>
    )
}

function Title(){
    return (
        <div className="mb-6 grid gap-2.5">
            <Skel className="h-3 w-24" />
            <Skel className="h-14 w-[min(420px,80%)]" />
            <Skel className="h-4 w-[min(360px,70%)]" />
        </div>
    )
}

function PageSkeleton({ kind='cards' }){
    let body
    if(kind==='board'){
        body=(
            <div className="grid items-start gap-5 min-[921px]:grid-cols-[290px_minmax(0,1fr)]">
                <Skel className="hidden h-[560px] rounded-[22px] min-[921px]:block" />
                <div className="grid gap-5">
                    <Skel className="h-[clamp(380px,48vh,470px)] rounded-[26px]" />
                    <Skel className="h-[210px] rounded-[26px]" />
                </div>
            </div>
        )
    }
    else if(kind==='host'){
        body=(
            <>
                <Title />
                <div className="grid items-start gap-5 min-[921px]:grid-cols-[minmax(0,1fr)_340px]">
                    <Skel className="h-[440px] rounded-[26px]" />
                    <Skel className="h-[300px] rounded-[22px]" />
                </div>
            </>
        )
    }
    else if(kind==='sheets'){
        body=(
            <>
                <Title />
                <div className="mb-6 flex gap-1.5">{[0,1,2].map(i=><Skel key={i} className="h-[46px] w-[74px]" />)}</div>
                <SkelCards count={4} className="h-[260px]" />
            </>
        )
    }
    else{
        body=(
            <>
                <Title />
                <SkelCards count={3} />
            </>
        )
    }
    return (
        <div className="min-h-screen bg-night font-text text-fg" aria-busy="true" aria-label="Loading">
            <div className="mx-auto max-w-[1240px] px-4 pt-[18px] pb-12 sm:px-5">
                <Header pills={kind==='board' ? 4 : kind==='host' ? 1 : 2} />
                {body}
            </div>
        </div>
    )
}

export default PageSkeleton
