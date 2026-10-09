import {env} from 'cloudflare:workers';
import {handleApi} from '@/lib/autocars-api';
export const dynamic='force-dynamic';
export function GET(request:Request){return handleApi(request,env);}
export function POST(request:Request){return handleApi(request,env);}
export function PATCH(request:Request){return handleApi(request,env);}
export function PUT(request:Request){return handleApi(request,env);}
export function DELETE(request:Request){return handleApi(request,env);}
