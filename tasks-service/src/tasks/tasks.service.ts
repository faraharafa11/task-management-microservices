import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Task } from './task.entity';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly taskRepository: Repository<Task>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  async create(createTaskDto: CreateTaskDto) {
    const assignedUser = await this.getUser(createTaskDto.assignedUserId);

    const task = this.taskRepository.create(createTaskDto);
    const savedTask = await this.taskRepository.save(task);

    return {
      task: savedTask,
      assignedUser: {
        name: assignedUser.name,
        email: assignedUser.email,
      },
    };
  }

  async findAll() {
    const tasks = await this.taskRepository.find();

    return Promise.all(
      tasks.map(async (task) => {
        const assignedUser = await this.getUser(task.assignedUserId);

        return {
          task,
          assignedUser: {
            name: assignedUser.name,
            email: assignedUser.email,
          },
        };
      }),
    );
  }

  async findOne(id: number) {
    const task = await this.taskRepository.findOneBy({ id });

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    const assignedUser = await this.getUser(task.assignedUserId);

    return {
      task,
      assignedUser: {
        name: assignedUser.name,
        email: assignedUser.email,
      },
    };
  }

  async update(id: number, updateTaskDto: UpdateTaskDto) {
    await this.findOne(id);

    if (updateTaskDto.assignedUserId !== undefined) {
      await this.getUser(updateTaskDto.assignedUserId);
    }

    await this.taskRepository.update(id, updateTaskDto);

    return this.findOne(id);
  }

  async remove(id: number) {
    await this.findOne(id);

    await this.taskRepository.delete(id);

    return {
      message: 'Task deleted successfully',
    };
  }

  private async getUser(userId: number) {
  try {
    const baseUrl = this.configService.get<string>('USERS_SERVICE_URL');

    console.log('USERS_SERVICE_URL:', baseUrl);
    console.log('Calling:', `${baseUrl}/users/${userId}`);

    if (!baseUrl) {
      throw new Error('USERS_SERVICE_URL is missing');
    }

    const response = await firstValueFrom(
      this.httpService.get(`${baseUrl}/users/${userId}`),
    );

    console.log('Users Service response:', response.status);

    return response.data;
  } catch (error: any) {
    console.log('HTTP ERROR:', error?.message);
    console.log('HTTP STATUS:', error?.response?.status);
    console.log('HTTP URL:', error?.config?.url);

    if (error?.response?.status === 404) {
      throw new BadRequestException('Assigned user not found');
    }

    throw new ServiceUnavailableException(
      'Users Service is unavailable',
    );
  }
}
}