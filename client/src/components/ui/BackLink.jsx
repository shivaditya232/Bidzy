import { Link } from 'react-router-dom'

// The way back: a small "← Lobby" under the page header. Every page names its parent page
// (board/host -> lobby, results -> the auction, past auctions -> results, a round -> past auctions).
function BackLink({ to, children, className='' }) {
    return (
        <Link to={to}
            className={`group mb-3 flex w-max items-center gap-1.5 rounded py-1 text-[13px] font-semibold text-fg-2 no-underline transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${className}`}>
            <span aria-hidden="true" className="transition-transform duration-200 ease-bidzy group-hover:-translate-x-[3px]">←</span>
            {children}
        </Link>
    )
}

export default BackLink
