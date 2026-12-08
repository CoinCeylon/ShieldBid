import type { HTMLAttributes } from 'react';
// Adapted from shadcnblocks/status v1.0.0 (MIT), Layro.
type StatusProps=HTMLAttributes<HTMLSpanElement>&{status:'online'|'offline'|'maintenance'|'degraded'};
export const Status=({className='',status,...props}:StatusProps)=><span className={'status '+status+' '+className} {...props}/>;
export const StatusIndicator=({className='',...props}:HTMLAttributes<HTMLSpanElement>)=><span className={'status-indicator '+className} {...props}><span/><span/></span>;
export const StatusLabel=({className='',children,...props}:HTMLAttributes<HTMLSpanElement>)=><span className={className} {...props}>{children}</span>;
