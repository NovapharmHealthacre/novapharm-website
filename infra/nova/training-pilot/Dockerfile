# Build from repository root. BASE_IMAGE must be independently reviewed and digest-pinned.
ARG BASE_IMAGE
FROM ${BASE_IMAGE}
ARG BASE_IMAGE
RUN python -c 'import os,re; assert re.fullmatch(r"[^@ ]+@sha256:[a-f0-9]{64}",os.environ["BASE_IMAGE"])'
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /opt/nova
COPY tooling/python/nova_synthetic_training_baseline.py tooling/python/nova_sagemaker_pilot_train.py /opt/nova/
ENTRYPOINT ["python","/opt/nova/nova_sagemaker_pilot_train.py"]
CMD ["train"]
