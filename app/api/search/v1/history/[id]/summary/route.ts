import { NextRequest } from 'next/server'
import { proxyPostStream } from '../../../stream-proxy'

export async function POST(request: NextRequest) {
  return proxyPostStream(request)
}
