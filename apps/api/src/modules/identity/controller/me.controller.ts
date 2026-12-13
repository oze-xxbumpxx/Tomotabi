import {
  Body,
  Controller,
  Get,
  Inject,
  Patch,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Me } from "@tomotabi/contracts";
import type { Response } from "express";
import type { z as zod } from "zod";
import type { AuthenticatedRequest } from "../../../common/guard/authenticated-request.js";
import { CurrentUser } from "../../../common/guard/current-user.decorator.js";
import type { UserId } from "../../../common/domain/user-id.js";
import { ZodBodyPipe } from "../../../common/http/zod-body.pipe.js";
import { RenameMeBody } from "../../../generated/auth.zod.js";
import {
  GET_ME_INPUT_PORT,
  type GetMeInputPort,
} from "../adapter/inbound/get-me.input-port.js";
import {
  RENAME_ME_INPUT_PORT,
  type RenameMeInputPort,
} from "../adapter/inbound/rename-me.input-port.js";

type RenameMeBodyInput = zod.infer<typeof RenameMeBody>;

function unauthenticated(response: Response): UnauthorizedException {
  response.locals.code = "UNAUTHENTICATED";
  return new UnauthorizedException({
    code: "UNAUTHENTICATED",
    message: "Authentication required",
  });
}

@Controller("me")
export class MeController {
  constructor(
    @Inject(GET_ME_INPUT_PORT)
    private readonly getMe: GetMeInputPort,
    @Inject(RENAME_ME_INPUT_PORT)
    private readonly renameMe: RenameMeInputPort,
  ) {}

  @Get()
  async get(
    @CurrentUser() userId: UserId,
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Me> {
    response.setHeader("Cache-Control", "private, no-store");
    const me = await this.getMe.execute(userId, request.sessionExpiresAt);
    if (me === null) {
      throw unauthenticated(response);
    }
    return me;
  }

  @Patch()
  async rename(
    @CurrentUser() userId: UserId,
    @Req() request: AuthenticatedRequest,
    @Body(new ZodBodyPipe(RenameMeBody)) body: RenameMeBodyInput,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Me> {
    response.setHeader("Cache-Control", "private, no-store");
    const me = await this.renameMe.execute(
      userId,
      body.displayName,
      request.sessionExpiresAt,
    );
    if (me === null) {
      throw unauthenticated(response);
    }
    return me;
  }
}
