import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser, type AuthUser } from '../common/auth-user';
import { AskDto, FeedbackDto } from './assistant.dto';
import { AssistantService } from './assistant.service';

@Controller('assistant')
@UseGuards(JwtAuthGuard)
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get('status')
  status() {
    return this.assistant.status();
  }

  @Get('conversations')
  conversations(@CurrentUser() user: AuthUser) {
    return { items: this.assistant.listConversations(user) };
  }

  @Get('conversations/:id')
  conversation(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.assistant.getConversation(id, user);
  }

  @Delete('conversations/:id')
  deleteConversation(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.assistant.deleteConversation(id, user);
  }

  @Patch('messages/:id/feedback')
  feedback(@Param('id') id: string, @Body() dto: FeedbackDto, @CurrentUser() user: AuthUser) {
    return { message: this.assistant.setFeedback(id, dto, user) };
  }

  /** POST + text/event-stream：事件类型为 start / meta / delta / reset / done / error。 */
  @Post('ask')
  async ask(@Body() dto: AskDto, @CurrentUser() user: AuthUser, @Res() response: Response) {
    response.status(200);
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.setHeader('X-Accel-Buffering', 'no');
    response.flushHeaders();
    const send = (event: unknown): void => {
      if (!response.writableEnded) response.write(`data: ${JSON.stringify(event)}\n\n`);
    };
    try {
      for await (const event of this.assistant.streamAnswer(user, dto)) {
        send(event);
        if (response.destroyed) break;
      }
    } catch (error) {
      console.error('SSE ask failed', error);
      send({ type: 'error', message: '服务暂时无法处理你的问题，请稍后重试' });
    } finally {
      if (!response.writableEnded) response.end();
    }
  }
}
